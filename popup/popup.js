import {
  extractDomain,
  formatTime,
  getTodayString,
  getStartOfWeek,
  getStartOfMonth,
  applyTheme,
} from "../utils/utils.js";

import { Toast, debounce } from "../utils/ui-components.js";

const fallbackIconPath = "../icons/icon48.png";

// Mirrors settings.timeFormat; "compact" => "1h 30m", "detailed" => "1h 30m 45s"
let timeFormatSetting = "compact";

function setButtonLoading(button, isLoading) {
  button.classList.toggle("loading", isLoading);
  button.disabled = isLoading;
  button.setAttribute("aria-busy", String(isLoading));
}

function getFaviconUrl(domain) {
  return `https://icons.duckduckgo.com/ip3/${domain}.ico`;
}

const fallbackIcon = new Image();
fallbackIcon.src = fallbackIconPath;

function loadFavicon(imgElement, domain) {
  if (!domain) {
    imgElement.src = fallbackIconPath;
    return;
  }
  
  const faviconUrl = getFaviconUrl(domain);
  const testImg = new Image();
  
  testImg.onload = () => {
    if (testImg.naturalWidth > 1 && testImg.naturalHeight > 1) {
      imgElement.src = faviconUrl;
    } else {
      imgElement.src = fallbackIconPath;
    }
  };
  
  testImg.onerror = () => {
    imgElement.src = fallbackIconPath;
  };
  
  setTimeout(() => {
    if (!testImg.complete) {
      imgElement.src = fallbackIconPath;
    }
  }, 2000);
  
  testImg.src = faviconUrl;
}

// Display current website information with error handling
async function showCurrentSiteInfo() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const domainElement = document.getElementById("current-domain");
    const faviconElement = document.getElementById("current-favicon");
    const skeletonElement = document.getElementById("current-skeleton");
    const contentElement = document.getElementById("current-content");

    if (tabs.length === 0) {
      skeletonElement.style.display = "none";
      contentElement.style.display = "block";
      return;
    }

    const url = tabs[0].url;
    const domain = extractDomain(url);

    if (!domain) {
      domainElement.textContent = "New Tab or Local Page";
      faviconElement.src = fallbackIconPath;
      skeletonElement.style.display = "none";
      contentElement.style.display = "block";
      return;
    }

    requestAnimationFrame(() => {
      domainElement.textContent = domain;
      loadFavicon(faviconElement, domain);
    });

    const response = await chrome.runtime.sendMessage({ action: "getTimeData" });
    const timeData = response.timeData || {};
    const siteData = timeData[domain];

    requestAnimationFrame(() => {
      skeletonElement.style.display = "none";
      contentElement.style.display = "block";

      if (!siteData) {
        updateStat("today-time", 0);
        updateStat("total-time", 0);
        document.getElementById("visit-count").textContent = "0";
        return;
      }

      const today = getTodayString();
      const todayTime = siteData.daily && siteData.daily[today] ? siteData.daily[today] : 0;

      updateStat("today-time", todayTime);
      updateStat("total-time", siteData.totalTime);
      document.getElementById("visit-count").textContent = siteData.visits;
    });
  } catch (error) {
    console.error("Error showing current site info:", error);
  }
}

function formatBySetting(milliseconds) {
  return formatTime(milliseconds, timeFormatSetting === "compact");
}

function updateStat(id, time) {
  document.getElementById(id).textContent = formatBySetting(time);
  document.getElementById(id).title = formatTime(time, false);
}

// Display website ranking with charts
async function showSitesRanking(filter = "today") {
  const sitesListElement = document.getElementById("sites-list");
  const expandBtnElement = document.getElementById("expand-btn");

  // Keep skeletons if first load, otherwise content updates in place
  if (!sitesListElement.querySelector(".site-row")) {
    // Skeletons are already there by default in HTML
  }

  const response = await chrome.runtime.sendMessage({ action: "getTimeData" });
  const timeData = response.timeData || {};
  let filteredData = [];

  const today = getTodayString();
  const startOfWeek = getStartOfWeek();
  const startOfMonth = getStartOfMonth();

  // Process data based on filter
  for (const domain in timeData) {
    const siteData = timeData[domain];
    let time = 0;

    if (filter === "today") {
      time =
        siteData.daily && siteData.daily[today] ? siteData.daily[today] : 0;
    } else if (filter === "week") {
      if (siteData.daily) {
        for (const date in siteData.daily) {
          if (date >= startOfWeek) time += siteData.daily[date];
        }
      }
    } else if (filter === "month") {
      if (siteData.daily) {
        for (const date in siteData.daily) {
          if (date >= startOfMonth) time += siteData.daily[date];
        }
      }
    } else {
      // all
      time = siteData.totalTime;
    }

    if (time > 0) {
      filteredData.push({ domain, time });
    }
  }

  filteredData.sort((a, b) => b.time - a.time);

  if (filteredData.length === 0) {
    sitesListElement.innerHTML = '<div class="no-data">No data for this period</div>';
    expandBtnElement.style.display = "none";
    return;
  }

  const MAX_VISIBLE_ITEMS = 5;
  const isExpanded = expandBtnElement.getAttribute("data-expanded") === "true";
  const displayData = isExpanded ? filteredData : filteredData.slice(0, MAX_VISIBLE_ITEMS);
  const maxTime = filteredData[0].time;

  requestAnimationFrame(() => {
    const fragment = document.createDocumentFragment();
    
    displayData.forEach((item) => {
      const percentage = Math.max((item.time / maxTime) * 100, 2);
      const row = document.createElement("div");
      row.className = "site-row";
      row.title = `${item.domain}: ${formatTime(item.time, false)}`;
      
      const progressBg = document.createElement("div");
      progressBg.className = "site-progress-bg";
      progressBg.style.width = `${percentage}%`;
      
      const img = document.createElement("img");
      img.className = "site-icon";
      loadFavicon(img, item.domain);
      
      const siteInfo = document.createElement("div");
      siteInfo.className = "site-info";
      siteInfo.innerHTML = `
        <span class="site-name">${item.domain}</span>
        <span class="site-duration">${formatBySetting(item.time)}</span>
      `;
      
      row.appendChild(progressBg);
      row.appendChild(img);
      row.appendChild(siteInfo);
      fragment.appendChild(row);
    });

    sitesListElement.innerHTML = "";
    sitesListElement.appendChild(fragment);

    if (filteredData.length > MAX_VISIBLE_ITEMS) {
      expandBtnElement.style.display = "block";
      expandBtnElement.textContent = isExpanded ? "Show Less" : "Show More";
    } else {
      expandBtnElement.style.display = "none";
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
