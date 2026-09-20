import { extractDomain, getTodayString, getLocalDateString } from "./utils/utils.js";

// Store information about the current active tab
let currentTab = {
  id: null,
  url: null,
  domain: null,
  startTime: null,
};

// In-memory cache for time data
let timeDataCache = {};
let isDirty = false; // Flag to track if cache needs saving

const DEFAULT_RETENTION_DAYS = 90;
const MIN_RETENTION_DAYS = 7;
const PERSISTENCE_ALARM_NAME = "chronos-persist";
const PERSISTENCE_INTERVAL_MINUTES = 1;

// Lowered automatically when storage reports a quota error, so the extension
// degrades its history window instead of silently failing to persist anything.
let retentionDays = DEFAULT_RETENTION_DAYS;

function pruneDailyHistory() {
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const cutoffString = getLocalDateString(new Date(cutoff));

  Object.values(timeDataCache).forEach((domainEntry) => {
    if (!domainEntry || !domainEntry.daily) return;
    Object.keys(domainEntry.daily).forEach((dateKey) => {
      if (dateKey < cutoffString) {
        delete domainEntry.daily[dateKey];
      }
    });
  });
}

function isQuotaError(error) {
  return /quota/i.test(String((error && error.message) || error));
}

// Persist the in-memory cache. isDirty is only cleared on success, so a failed
// write is retried by the next alarm instead of being dropped for good.
async function saveTimeDataToStorage() {
  if (!isDirty) return;
  pruneDailyHistory();

  try {
    await chrome.storage.local.set({ timeData: timeDataCache });
    isDirty = false;
  } catch (error) {
    console.error("Chronos: failed to persist time data:", error);

    if (!isQuotaError(error)) return;

    const nextRetention = Math.max(
      MIN_RETENTION_DAYS,
      Math.floor(retentionDays / 2),
    );
    if (nextRetention === retentionDays) return;

    console.warn(
      `Chronos: storage quota exceeded, reducing history retention from ${retentionDays} to ${nextRetention} days`,
    );
    retentionDays = nextRetention;
    pruneDailyHistory();

    try {
      await chrome.storage.local.set({ timeData: timeDataCache });
      isDirty = false;
    } catch (retryError) {
      console.error("Chronos: retry after pruning also failed:", retryError);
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
  const today = getTodayString();

  if (!timeDataCache[domain]) {
    timeDataCache[domain] = {
      totalTime: 0,
      visits: 0,
      lastVisit: now,
      daily: {},
    };
  }

  if (!timeDataCache[domain].daily[today]) {
    timeDataCache[domain].daily[today] = 0;
  }

  timeDataCache[domain].totalTime += timeSpent;
  timeDataCache[domain].daily[today] += timeSpent;
  timeDataCache[domain].lastVisit = now;

  isDirty = true;

  // Reset start time to continue tracking
  currentTab.startTime = now;
}

// When a tab becomes active
async function handleTabActivated(activeInfo) {
  // Save time for the previous tab
  updateTimeSpent();

  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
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
  if (changeInfo.status === "complete" && tabId === currentTab.id) {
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

// When browser window focus changes
async function handleWindowFocusChanged(windowId) {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    // Browser lost focus, save time for current tab
    updateTimeSpent();
    currentTab.startTime = null;
    // Save data to storage when browser loses focus
    await saveTimeDataToStorage();
  } else {
    // Browser gained focus, restart timing
    try {
      const tabs = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (tabs.length > 0) {
        const tab = tabs[0];
        const domain = extractDomain(tab.url);

        currentTab = {
          id: tab.id,
          url: tab.url,
          domain: domain,
          startTime: Date.now(),
        };
      }
    } catch (e) {
      console.error("Error in handleWindowFocusChanged:", e);
    }
  }
}

// Handle idle state changes
async function handleIdleStateChanged(newState) {
  console.log("Idle state changed to:", newState);
  if (newState === "idle" || newState === "locked") {
    updateTimeSpent();
    currentTab.startTime = null;
    await saveTimeDataToStorage();
  } else if (newState === "active") {
    try {
      const tabs = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (tabs.length > 0) {
        const tab = tabs[0];
        const domain = extractDomain(tab.url);
        currentTab = {
          id: tab.id,
          url: tab.url,
          domain: domain,
          startTime: Date.now(),
        };
      } else {
        currentTab.startTime = Date.now();
      }
    } catch (e) {
      console.error("Error in handleIdleStateChanged:", e);
      currentTab.startTime = Date.now();
    }
  }
}

function initializePersistenceAlarm() {
  chrome.alarms.create(PERSISTENCE_ALARM_NAME, {
    periodInMinutes: PERSISTENCE_INTERVAL_MINUTES,
  });
}

// Register event listeners
chrome.tabs.onActivated.addListener(handleTabActivated);
chrome.tabs.onUpdated.addListener(handleTabUpdated);
chrome.windows.onFocusChanged.addListener(handleWindowFocusChanged);
chrome.idle.onStateChanged.addListener(handleIdleStateChanged);
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === PERSISTENCE_ALARM_NAME) {
    saveTimeDataToStorage();
  }
});

// Initialize
async function initializeBackgroundScript() {
  const result = await chrome.storage.local.get(["timeData"]);
  timeDataCache = result.timeData || {};

  initializePersistenceAlarm();

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs.length > 0) {
      const tab = tabs[0];
      const domain = extractDomain(tab.url);

      currentTab = {
        id: tab.id,
        url: tab.url,
        domain: domain,
        startTime: Date.now(),
      };
    }
  } catch (e) {
    console.error("Error during initialization:", e);
  }
}

initializeBackgroundScript();

// Listen for messages from popup/options page
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "saveTimeData") {
    saveTimeDataToStorage().then(() => {
      sendResponse({ status: "success" });
    });
    return true; // Indicates that sendResponse will be called asynchronously
  } else if (message.action === "getTimeData") {
    sendResponse({ timeData: timeDataCache });
    return true;
  } else if (message.action === "clearTimeDataCache") {
    timeDataCache = {}; // Clear in-memory cache
    isDirty = true;
    saveTimeDataToStorage(); // Persist empty cache to storage
    sendResponse({ status: "success" });
    return true;
  } else if (message.action === "updateTimeDataCache") {
    timeDataCache = message.data; // Update in-memory cache with imported data
    isDirty = true;
    sendResponse({ status: "success" });
    return true;
  }
});

// Save data before browser closes (best effort)
chrome.windows.onRemoved.addListener(async (windowId) => {
  const allWindows = await chrome.windows.getAll();
  if (allWindows.length === 0) {
    updateTimeSpent();
    await saveTimeDataToStorage();
  }
});

chrome.runtime.onSuspend.addListener(async () => {
  updateTimeSpent();
  await saveTimeDataToStorage();
});
