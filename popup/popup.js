import { extractDomain, formatTime, getTodayString, applyTheme } from "../utils/utils.js";

import { getTimeForPeriod } from "../utils/usage-stats.js";

import { EmptyState, ErrorState, Toast, debounce } from "../utils/ui-components.js";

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

function getFaviconUrl(domain) {
  return `https://icons.duckduckgo.com/ip3/${domain}.ico`;
}

// domain -> resolved src, so each domain is probed at most once per popup
// session. Without this, every 5 second refresh of the current-site card and
// every ranking re-render fired a fresh request at the favicon service.
const faviconCache = new Map();

function loadFavicon(imgElement, domain) {
  if (!domain) {
    imgElement.src = fallbackIconPath;
    return;
  }

  const cached = faviconCache.get(domain);
  if (cached) {
    imgElement.src = cached;
    return;
  }

  const faviconUrl = getFaviconUrl(domain);
  const probe = new Image();
  let settled = false;
  let timeoutId;

  const settle = (src) => {
    if (settled) return;
    settled = true;
    clearTimeout(timeoutId);
    faviconCache.set(domain, src);
    imgElement.src = src;
  };

  probe.onload = () => {
    const usable = probe.naturalWidth > 1 && probe.naturalHeight > 1;
    settle(usable ? faviconUrl : fallbackIconPath);
  };

  probe.onerror = () => settle(fallbackIconPath);

  timeoutId = setTimeout(() => settle(fallbackIconPath), 2000);

  probe.src = faviconUrl;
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

    if (tabs.length === 0) {
      revealContent();
      return;
    }

    const domain = extractDomain(tabs[0].url);

    if (!domain) {
      revealContent();
      document.getElementById("current-domain").textContent = "New Tab or Local Page";
      document.getElementById("current-favicon").src = fallbackIconPath;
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
      loadFavicon(document.getElementById("current-favicon"), domain);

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

function exportPopupData() {
  const exportBtn = document.getElementById("export-btn");
  setButtonLoading(exportBtn, true);

  chrome.storage.local.get(["timeData"], (result) => {
    try {
      const dataStr = JSON.stringify(result.timeData || {}, null, 2);
      const blob = new Blob([dataStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chronos-data-${getTodayString()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      Toast.success("Data exported", 3000);
    } catch (error) {
      Toast.error("Export failed: " + error.message, 3000);
    } finally {
      setButtonLoading(exportBtn, false);
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const faLink = document.getElementById('fa-stylesheet');
  if (faLink) {
    faLink.media = 'all';
  }

  chrome.storage.onChanged.addListener(handleStorageChange);
  window.addEventListener("unload", () => {
    chrome.storage.onChanged.removeListener(handleStorageChange);
  });

  initFilterButtons();

  document.getElementById("options-btn").addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });

  document.getElementById("export-btn").addEventListener("click", exportPopupData);

  // Load settings before the first paint so the time format setting applies to
  // the initial render instead of being applied after it.
  chrome.storage.local.get(["settings"], (result) => {
    const settings = result.settings || {};
    timeFormatSetting = resolveTimeFormat(settings);
    applyThemeState(settings.theme || "system");
    bindThemeToggle();

    requestAnimationFrame(() => {
      requestIdleCallback(() => {
        showCurrentSiteInfo();
        showSitesRanking("today");
      }, { timeout: 100 });
    });
  });

  setInterval(showCurrentSiteInfo, 5000);
});
