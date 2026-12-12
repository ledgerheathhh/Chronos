import { extractDomain, formatTime, applyTheme } from "../utils/utils.js";

import { downloadUsageData } from "../utils/usage-data.js";
import { getTimeForPeriod } from "../utils/usage-stats.js";

import {
  EmptyState,
  ErrorState,
  Toast,
  debounce,
  promoteDeferredStylesheets,
} from "../utils/ui-components.js";

// Promote the deferred third-party stylesheets first: the glyphs and the Sora
// font are the only reason those two CDNs are contacted, and waiting until
// DOMContentLoaded to apply them made both pop in visibly after the popup had
// already rendered.
promoteDeferredStylesheets();

const fallbackIconPath = "../icons/icon48.png";

// Mirrors settings.timeFormat; "compact" => "1h 30m", "detailed" => "1h 30m 45s"
let timeFormatSetting = "compact";

// Set once per outage so the 5 second poll does not spam toasts.
let hasReportedSiteError = false;

function setButtonLoading(button, isLoading) {
  button.classList.toggle("loading", isLoading);
  button.disabled = isLoading;
  button.setAttribute("aria-busy", String(isLoading));
}

function getFaviconUrl(pageUrl) {
  const faviconUrl = new URL(chrome.runtime.getURL("/_favicon/"));
  faviconUrl.searchParams.set("pageUrl", pageUrl);
  faviconUrl.searchParams.set("size", "32");
  return faviconUrl.toString();
}

// Share in-flight lookups between the current-site card and ranking rows.
const faviconCache = new Map();

function loadFavicon(imgElement, domain, pageUrl) {
  let icon = faviconCache.get(domain);
  if (!icon) {
    const url = getFaviconUrl(pageUrl || `https://${domain}/`);
    icon = new Promise((resolve) => {
      const probe = new Image();
      const timeout = setTimeout(() => resolve(fallbackIconPath), 2000);
      probe.onload = () => {
        clearTimeout(timeout);
        resolve(probe.naturalWidth > 1 && probe.naturalHeight > 1 ? url : fallbackIconPath);
      };
      probe.onerror = () => {
        clearTimeout(timeout);
        resolve(fallbackIconPath);
      };
      probe.src = url;
    });
    faviconCache.set(domain, icon);
  }

  imgElement.dataset.domain = domain;
  icon.then((src) => {
    if (imgElement.dataset.domain === domain && imgElement.src !== src) imgElement.src = src;
  });
}

function formatBySetting(milliseconds) {
  return formatTime(milliseconds, timeFormatSetting === "compact");
}

function setStatText(id, text, title) {
  const element = document.getElementById(id);
  element.textContent = text;
  if (title !== undefined) element.title = title;
}

function updateStat(id, time) {
  setStatText(id, formatBySetting(time), formatTime(time, false));
}

// Shown when the numbers are genuinely unknown, which is more honest than
// rendering zeros that look like real measurements.
function showStatsUnavailable() {
  setStatText("today-time", "--", "");
  setStatText("total-time", "--", "");
  setStatText("visit-count", "--", "");
}

// Display current website information, degrading gracefully when the background
// service worker cannot be reached.
async function showCurrentSiteInfo() {
  const skeletonElement = document.getElementById("current-skeleton");
  const contentElement = document.getElementById("current-content");

  const revealContent = () => {
    skeletonElement.style.display = "none";
    contentElement.style.display = "block";
  };

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });

    const tabUrl = tabs[0]?.url;
    const domain = extractDomain(tabUrl);

    if (!domain) {
      revealContent();
      document.getElementById("current-domain").textContent = "New Tab or Local Page";
      const icon = document.getElementById("current-favicon");
      delete icon.dataset.domain;
      icon.src = fallbackIconPath;
      showStatsUnavailable();
      return;
    }

    // Ask only for this domain. The poll below runs every 5 seconds, and
    // requesting the whole dataset would clone every domain's 90 day history
    // over the message channel to read a single key.
    const response = await chrome.runtime.sendMessage({
      action: "getSiteData",
      domain,
    });
    const siteData = (response && response.siteData) || null;

    hasReportedSiteError = false;

    requestAnimationFrame(() => {
      revealContent();
      document.getElementById("current-domain").textContent = domain;
      loadFavicon(document.getElementById("current-favicon"), domain, tabUrl);

      if (!siteData) {
        updateStat("today-time", 0);
        updateStat("total-time", 0);
        setStatText("visit-count", "0");
        return;
      }

      updateStat("today-time", getTimeForPeriod(siteData, "today"));
      updateStat("total-time", siteData.totalTime || 0);
      setStatText("visit-count", String(siteData.visits || 0));
    });
  } catch (error) {
    console.error("Error showing current site info:", error);

    // This function is the only thing that reveals the card, so without an
    // explicit reveal a failed fetch would leave the skeleton on screen
    // forever. Report once per outage instead of on every 5 second poll.
    revealContent();
    showStatsUnavailable();

    if (!hasReportedSiteError) {
      hasReportedSiteError = true;
      Toast.error("Could not reach the tracking service", 4000);
    }
  }
}

// Display the site ranking for the selected period.
async function showSitesRanking(filter = "today") {
  const sitesListElement = document.getElementById("sites-list");
  const expandBtnElement = document.getElementById("expand-btn");

  const isExpanded = expandBtnElement.getAttribute("data-expanded") === "true";
  let visible, hasMore;
  try {
    ({ visible, hasMore } = await chrome.runtime.sendMessage({
      action: "getRanking",
      period: filter,
      expanded: isExpanded,
    }));
  } catch (error) {
    console.error("Error loading site ranking:", error);
    expandBtnElement.style.display = "none";
    ErrorState.show(sitesListElement, "Could not load your site ranking", () =>
      showSitesRanking(filter),
    );
    return;
  }

  if (visible.length === 0) {
    expandBtnElement.style.display = "none";
    EmptyState.show(
      sitesListElement,
      "No data for this period",
      "Browse a few sites and check back",
    );
    return;
  }

  const maxTime = visible[0].time;

  requestAnimationFrame(() => {
    const fragment = document.createDocumentFragment();

    visible.forEach((item) => {
      const percentage = Math.max((item.time / maxTime) * 100, 2);

      const row = document.createElement("div");
      row.className = "site-row";
      row.title = `${item.domain}: ${formatTime(item.time, false)}`;

      const progressBg = document.createElement("div");
      progressBg.className = "site-progress-bg";
      progressBg.style.width = `${percentage}%`;

      const img = document.createElement("img");
      img.className = "site-icon";
      img.alt = "";
      img.decoding = "async";
      loadFavicon(img, item.domain);

      const siteInfo = document.createElement("div");
      siteInfo.className = "site-info";

      const name = document.createElement("span");
      name.className = "site-name";
      name.textContent = item.domain;

      const duration = document.createElement("span");
      duration.className = "site-duration";
      duration.textContent = formatBySetting(item.time);

      siteInfo.append(name, duration);
      row.append(progressBg, img, siteInfo);
      fragment.appendChild(row);
    });

    sitesListElement.textContent = "";
    sitesListElement.appendChild(fragment);

    expandBtnElement.style.display = hasMore ? "block" : "none";
    if (hasMore) {
      expandBtnElement.textContent = isExpanded ? "Show Less" : "Show More";
    }
  });
}

function applyThemeState(theme) {
  updateThemeIcon(theme);
  applyTheme(theme);
}

function resolveTimeFormat(settings = {}) {
  return settings.timeFormat === "detailed" ? "detailed" : "compact";
}

function rerenderRanking() {
  const activeFilter = document.querySelector(".tab-btn.active");
  showSitesRanking(activeFilter ? activeFilter.dataset.filter : "today");
}

function handleStorageChange(changes, areaName) {
  if (areaName !== "local" || !changes.settings) return;
  const settings = changes.settings.newValue || {};
  applyThemeState(settings.theme || "system");

  const nextTimeFormat = resolveTimeFormat(settings);
  if (nextTimeFormat !== timeFormatSetting) {
    timeFormatSetting = nextTimeFormat;
    showCurrentSiteInfo();
    rerenderRanking();
  }
}

function bindThemeToggle() {
  const themeToggle = document.getElementById("theme-toggle");

  themeToggle.addEventListener("click", () => {
    chrome.storage.local.get(["settings"], (result) => {
      const settings = result.settings || {};
      let nextTheme = "light";
      if (settings.theme === "light") nextTheme = "dark";
      else if (settings.theme === "dark") nextTheme = "system";

      settings.theme = nextTheme;
      // Persisting to storage is enough: every page already syncs through
      // chrome.storage.onChanged, so no runtime message is required.
      chrome.storage.local.set({ settings }, () => {
        applyThemeState(nextTheme);
      });
    });
  });
}

function updateThemeIcon(theme) {
  const icon = document.querySelector("#theme-toggle i");
  icon.className = "fas";
  if (theme === "light") icon.classList.add("fa-sun");
  else if (theme === "dark") icon.classList.add("fa-moon");
  else icon.classList.add("fa-desktop");
}

function initFilterButtons() {
  const buttons = document.querySelectorAll(".tab-btn");
  const debouncedShowRanking = debounce((filter) => showSitesRanking(filter), 150);
  
  buttons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      buttons.forEach((b) => b.classList.remove("active"));
      e.target.classList.add("active");
      debouncedShowRanking(e.target.dataset.filter);
    });
  });

  document.getElementById("expand-btn").addEventListener("click", (e) => {
    const isExpanded = e.target.getAttribute("data-expanded") === "true";
    e.target.setAttribute("data-expanded", !isExpanded);
    const activeFilter =
      document.querySelector(".tab-btn.active").dataset.filter;
    showSitesRanking(activeFilter);
  });
}

async function exportPopupData() {
  const exportBtn = document.getElementById("export-btn");
  setButtonLoading(exportBtn, true);
  try {
    await downloadUsageData();
    Toast.success("Data exported", 3000);
  } catch (error) {
    Toast.error("Export failed: " + error.message, 3000);
  } finally {
    setButtonLoading(exportBtn, false);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  chrome.storage.onChanged.addListener(handleStorageChange);
  window.addEventListener("unload", () => {
    chrome.storage.onChanged.removeListener(handleStorageChange);
  });

  initFilterButtons();

  document.getElementById("options-btn").addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });

  document.getElementById("export-btn").addEventListener("click", exportPopupData);

  // Load settings before the first render so the time format setting applies to
  // the initial render instead of being applied after it. This read is small
  // and cheap; what it must not do is gate the data fetches behind further
  // deferral.
  chrome.storage.local.get(["settings"], (result) => {
    const settings = result.settings || {};
    timeFormatSetting = resolveTimeFormat(settings);
    applyThemeState(settings.theme || "system");
    bindThemeToggle();

    // Dispatched immediately. These used to sit behind a rAF ->
    // requestIdleCallback hop, which held the first message back by a frame plus
    // up to the idle timeout while the popup showed placeholder zeros and
    // skeleton rows. The round trips themselves are the slow part, and they are
    // already off the critical path of the first paint.
    showCurrentSiteInfo();
    showSitesRanking("today");
  });

  setInterval(showCurrentSiteInfo, 5000);
});
