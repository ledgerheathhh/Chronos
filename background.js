import { extractDomain, getLocalDateString } from "./utils/utils.js";
import { paginateRankedRows, rankSitesByPeriod } from "./utils/usage-stats.js";
import { mergeTimeData, sanitizeImportedTimeData } from "./utils/data-portability.js";

// Store information about the current active tab
let currentTab = {
  id: null,
  url: null,
  domain: null,
  startTime: null,
};

let isIdle;
let hasFocus;
let tabRevision = 0;

// In-memory cache for time data
let timeDataCache = {};
let isDirty = false; // Flag to track if cache needs saving

// Resolves once the stored snapshot has been loaded into timeDataCache. Message
// handlers await it, because a message that wakes a suspended worker is
// delivered before the top-level `await` in initializeBackgroundScript()
// settles — answering from the empty initial cache would render a zeroed popup.
//
// It covers the storage read only. Restoring the active tab is a separate task
// (see restoreActiveTab) — folding that chrome.tabs.query() into this promise
// added a full round trip to every popup response for no benefit.
let initializationPromise = Promise.resolve();

const DEFAULT_RETENTION_DAYS = 90;
const MIN_RETENTION_DAYS = 7;
const PERSISTENCE_ALARM_NAME = "chronos-persist";
const PERSISTENCE_INTERVAL_MINUTES = 1;

// Lowered automatically when storage reports a quota error, so the extension
// degrades its history window instead of silently failing to persist anything.
let retentionDays = DEFAULT_RETENTION_DAYS;

let lastPrunedCutoff;
let loadFailed = false;
let writeQueue = Promise.resolve();

// A failed request must not block subsequent writes.
function enqueueWrite(task) {
  const result = writeQueue.then(task);
  writeQueue = result.catch(() => {});
  return result;
}

function pruneDailyHistory(data = timeDataCache) {
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const cutoffString = getLocalDateString(new Date(cutoff));

  if (data === timeDataCache && lastPrunedCutoff === cutoffString) return cutoffString;

  Object.values(data).forEach((domainEntry) => {
    if (!domainEntry || !domainEntry.daily) return;
    Object.keys(domainEntry.daily).forEach((dateKey) => {
      if (dateKey < cutoffString) {
        delete domainEntry.daily[dateKey];
      }
    });
  });
  return cutoffString;
}

function isQuotaError(error) {
  return /quota/i.test(String((error && error.message) || error));
}

// Clear the flag before dispatch so edits during the write stay dirty.
async function writeSnapshot() {
  lastPrunedCutoff = pruneDailyHistory();
  isDirty = false;
  try {
    await chrome.storage.local.set({ timeData: timeDataCache });
  } catch (error) {
    isDirty = true;
    throw error;
  }
}

function saveTimeDataToStorage() {
  return enqueueWrite(persistTimeData);
}

async function persistTimeData() {
  if (loadFailed) return false;
  if (!isDirty) return true;

  try {
    await writeSnapshot();
    return true;
  } catch (error) {
    console.error("Chronos: failed to persist time data:", error);

    if (!isQuotaError(error)) return false;

    const nextRetention = Math.max(
      MIN_RETENTION_DAYS,
      Math.floor(retentionDays / 2),
    );
    if (nextRetention === retentionDays) return false;

    console.warn(
      `Chronos: storage quota exceeded, reducing history retention from ${retentionDays} to ${nextRetention} days`,
    );
    retentionDays = nextRetention;

    try {
      await writeSnapshot();
      return true;
    } catch (retryError) {
      console.error("Chronos: retry after pruning also failed:", retryError);
      return false;
    }
  }
}

// Update the usage time of the current tab
function updateTimeSpent() {
  if (!currentTab.startTime || !currentTab.domain) return;

  const now = Date.now();
  const timeSpent = now - currentTab.startTime;

  // Only record if the time spent is more than 1 second
  if (timeSpent < 1000) return;

  const domain = currentTab.domain;

  if (!timeDataCache[domain]) {
    timeDataCache[domain] = {
      totalTime: 0,
      visits: 0,
      lastVisit: now,
      daily: {},
    };
  }

  const entry = timeDataCache[domain];
  // Local days can be shorter or longer than 24 hours.
  let cursor = currentTab.startTime;
  while (cursor < now) {
    const date = new Date(cursor);
    const key = getLocalDateString(date);
    const end = Math.min(now, date.setHours(24, 0, 0, 0));
    entry.daily[key] = (entry.daily[key] || 0) + (end - cursor);
    cursor = end;
  }
  entry.totalTime += timeSpent;
  entry.lastVisit = now;

  isDirty = true;

  // Reset start time to continue tracking
  currentTab.startTime = now;
}

// When a tab becomes active
async function handleTabActivated(activeInfo) {
  if (isIdle || hasFocus === false) return;
  const revision = ++tabRevision;
  await trackingReady;
  if (revision !== tabRevision || isIdle !== false || !hasFocus) return;
  updateTimeSpent();
  currentTab.startTime = null;

  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (revision !== tabRevision) return;
    const domain = extractDomain(tab.url);

    currentTab = {
      id: tab.id,
      url: tab.url,
      domain: domain,
      startTime: Date.now(),
    };

    if (domain) {
      if (!timeDataCache[domain]) {
        timeDataCache[domain] = {
          totalTime: 0,
          visits: 0,
          lastVisit: Date.now(),
          daily: {},
        };
      }
      timeDataCache[domain].visits += 1;
      isDirty = true;
    }
  } catch (e) {
    console.error("Error in handleTabActivated:", e);
  }
}

// When a tab is updated
async function handleTabUpdated(tabId, changeInfo, tab) {
  if (changeInfo.status !== "complete") return;
  await initializationPromise;
  if (currentTab.startTime !== null && tabId === currentTab.id) {
    // Save time for the previous URL
    updateTimeSpent();

    const domain = extractDomain(tab.url);

    // If domain hasn't changed, just update the URL
    if (domain === currentTab.domain) {
      currentTab.url = tab.url;
      return;
    }

    currentTab = {
      id: tab.id,
      url: tab.url,
      domain: domain,
      startTime: Date.now(),
    };

    if (domain) {
      if (!timeDataCache[domain]) {
        timeDataCache[domain] = {
          totalTime: 0,
          visits: 0,
          lastVisit: Date.now(),
          daily: {},
        };
      }
      timeDataCache[domain].visits += 1;
      isDirty = true;
    }
  }
}

// A focus event and an idle event can arrive in either order.
async function refreshTracking() {
  ++tabRevision;
  updateTimeSpent();
  currentTab.startTime = null;
  if (isIdle || !hasFocus) {
    await saveTimeDataToStorage();
  } else {
    await restoreActiveTab();
  }
}

function handleWindowFocusChanged(windowId) {
  hasFocus = windowId !== chrome.windows.WINDOW_ID_NONE;
  return refreshTracking();
}

function handleIdleStateChanged(newState) {
  isIdle = newState !== "active";
  return refreshTracking();
}

// The alarm is what makes persistence survive service worker suspension.
//
// It is created only when absent: chrome.alarms.create() *replaces* an alarm
// that already exists, which resets its schedule. This worker is restarted by
// every tab switch, focus change and alarm delivery, so re-creating the alarm
// on each start kept pushing the next fire further out — past the point where
// the worker is torn down again, taking the unsaved in-memory delta with it.
async function ensurePersistenceAlarm() {
  try {
    const existing = await chrome.alarms.get(PERSISTENCE_ALARM_NAME);
    if (existing) return;

    await chrome.alarms.create(PERSISTENCE_ALARM_NAME, {
      periodInMinutes: PERSISTENCE_INTERVAL_MINUTES,
    });
  } catch (error) {
    console.error("Chronos: could not create the persistence alarm:", error);
  }
}

async function handleAlarm(alarm) {
  if (alarm.name === PERSISTENCE_ALARM_NAME) {
    await initializationPromise;
    updateTimeSpent();
    await saveTimeDataToStorage();
  }
}

async function handleWindowRemoved() {
  try {
    const allWindows = await chrome.windows.getAll();
    if (allWindows.length > 0) return;

    // Last window closed. Best effort only: the browser may tear this worker
    // down before the write resolves, which is why the alarm also exists.
    await handleWindowFocusChanged(chrome.windows.WINDOW_ID_NONE);
  } catch (error) {
    console.error("Chronos: error while flushing on window close:", error);
  }
}

async function handleSuspend() {
  try {
    updateTimeSpent();
    await saveTimeDataToStorage();
  } catch (error) {
    console.error("Chronos: error while flushing on suspend:", error);
  }
}

// Answer with a single domain's entry. The popup polls this every 5 seconds;
// returning the whole dataset would structured-clone every domain's 90 day
// history over the message channel on each poll to read one key.
function respondWithSiteData(message, sendResponse) {
  initializationPromise.then(() => {
    updateTimeSpent();
    const domain = typeof message.domain === "string" ? message.domain : null;
    sendResponse({ siteData: (domain && timeDataCache[domain]) || null });
  });
}

async function changeUsageData(message) {
  if (loadFailed) throw new Error("Could not load saved data. Please reload the extension.");
  if (message.action === "clearTimeDataCache") {
    await chrome.storage.local.set({ timeData: {} });
    timeDataCache = {};
    if (currentTab.startTime !== null) currentTab.startTime = Date.now();
    isDirty = false;
    return;
  }

  updateTimeSpent();
  if (message.action === "saveTimeData") {
    if (!(await persistTimeData())) throw new Error("Could not save usage data.");
    return;
  }

  const imported = sanitizeImportedTimeData(message.data);
  if (!Object.keys(imported).length) throw new Error("No usable site data found in this file.");

  // Publish only after a successful write. Keep tracking against the live
  // cache while storage is pending, and reapply the import if it changed.
  const merged = mergeTimeData(timeDataCache, imported);
  const cutoff = pruneDailyHistory(merged);
  const wasDirty = isDirty;
  isDirty = false;
  try {
    await chrome.storage.local.set({ timeData: merged });
  } catch (error) {
    isDirty ||= wasDirty;
    throw error;
  }
  if (isDirty) {
    const updated = mergeTimeData(timeDataCache, imported);
    lastPrunedCutoff = pruneDailyHistory(updated);
    timeDataCache = updated;
  } else {
    timeDataCache = merged;
    lastPrunedCutoff = cutoff;
  }
}

function handleMessage(message, sender, sendResponse) {
  if (!message || typeof message.action !== "string") return undefined;

  switch (message.action) {
    case "getRanking":
      initializationPromise.then(() => {
        updateTimeSpent();
        const rows = rankSitesByPeriod(timeDataCache, message.period);
        sendResponse(paginateRankedRows(rows, { expanded: message.expanded }));
      });
      return true;

    case "getTimeData":
      initializationPromise.then(() => {
        updateTimeSpent();
        sendResponse(loadFailed ? { error: "Could not load saved data." } : { timeData: timeDataCache });
      });
      return true;

    case "getSiteData":
      respondWithSiteData(message, sendResponse);
      return true;

    case "saveTimeData":
    case "clearTimeDataCache":
    case "importTimeData":
      initializationPromise
        .then(() => enqueueWrite(() => changeUsageData(message)))
        .then(
          () => sendResponse({ status: "success" }),
          (error) => sendResponse({ status: "error", error: error.message }),
        );
      return true;

    default:
      return undefined;
  }
}

// --- Event listener registration --------------------------------------------
// All listeners are registered synchronously during module evaluation, so an
// alarm or message that starts this worker is never missed while the stored
// snapshot is still loading.
chrome.tabs.onActivated.addListener(handleTabActivated);
chrome.tabs.onUpdated.addListener(handleTabUpdated);
chrome.windows.onFocusChanged.addListener(handleWindowFocusChanged);
chrome.windows.onRemoved.addListener(handleWindowRemoved);
chrome.idle.onStateChanged.addListener(handleIdleStateChanged);
chrome.alarms.onAlarm.addListener(handleAlarm);
chrome.runtime.onMessage.addListener(handleMessage);
chrome.runtime.onSuspend.addListener(handleSuspend);

// Load the stored snapshot into the in-memory cache. This is all a message
// handler needs, so it alone backs initializationPromise.
async function initializeBackgroundScript() {
  try {
    const result = await chrome.storage.local.get(["timeData"]);
    timeDataCache = result.timeData || {};
  } catch (error) {
    // Never let this reject: a failed load used to abort the rest of
    // initialization, which meant the persistence alarm was never created and
    // nothing was written for the lifetime of that worker.
    console.error("Chronos: failed to load stored time data:", error);
    loadFailed = true;
  }
}

// Events delivered during startup take precedence over the initial probes.
async function readTrackingState() {
  try {
    const [state, window] = await Promise.all([
      chrome.idle.queryState(60),
      chrome.windows.getLastFocused(),
    ]);
    isIdle ??= state !== "active";
    hasFocus ??= window.focused;
  } catch (error) {
    console.error("Chronos: could not restore tracking state:", error);
  }
}

// Keep tab and activity queries off the popup's storage read path.
async function restoreActiveTab() {
  const revision = tabRevision;
  try {
    const [tabs] = await Promise.all([
      chrome.tabs.query({ active: true, currentWindow: true }),
      trackingReady,
    ]);
    if (revision !== tabRevision || isIdle !== false || !hasFocus || !tabs.length) return;

    const tab = tabs[0];
    currentTab = {
      id: tab.id,
      url: tab.url,
      domain: extractDomain(tab.url),
      startTime: Date.now(),
    };
  } catch (e) {
    console.error("Error during initialization:", e);
  }
}

initializationPromise = initializeBackgroundScript();
const trackingReady = Promise.all([initializationPromise, readTrackingState()]);
restoreActiveTab();
ensurePersistenceAlarm();
