import { getTodayString, applyTheme } from "../utils/utils.js";
import { Modal, Toast } from "../utils/ui-components.js";

function setButtonLoading(button, isLoading) {
  button.classList.toggle("loading", isLoading);
  button.disabled = isLoading;
  button.setAttribute("aria-busy", String(isLoading));
}

function syncThemeUI(settings = {}) {
  const themeSetting = settings.theme || "system";
  const themeSelect = document.getElementById("theme-setting");
  if (themeSelect.value !== themeSetting) {
    themeSelect.value = themeSetting;
  }
  applyTheme(themeSetting);
}

// Save settings
function saveOptions() {
  const timeFormat = document.getElementById("time-format").value;
  const themeSetting = document.getElementById("theme-setting").value;
  const saveBtn = document.getElementById("save-btn");

  setButtonLoading(saveBtn, true);
  
  chrome.storage.local.get(["settings"], function (result) {
    const settings = result.settings || {};
    settings.timeFormat = timeFormat;
    settings.theme = themeSetting;

    chrome.storage.local.set({ settings: settings }, function () {
      setButtonLoading(saveBtn, false);
      Toast.success("Settings saved", 3000);
      applyTheme(themeSetting);
      // Other pages pick this up via chrome.storage.onChanged.
    });
  });
}

// Load settings
function loadOptions() {
  chrome.storage.local.get(["settings"], function (result) {
    const settings = result.settings || {};

    if (settings.timeFormat) {
      document.getElementById("time-format").value = settings.timeFormat;
    }

    syncThemeUI(settings);
  });
}

function handleStorageChange(changes, areaName) {
  if (areaName !== "local" || !changes.settings) return;
  syncThemeUI(changes.settings.newValue || {});
}

// Clear all data
function clearAllData() {
  Modal.show({
    title: "Clear All Data",
    message: "Are you sure you want to clear all usage time data? This action cannot be undone.",
    confirmText: "Clear Data",
    cancelText: "Cancel",
    onConfirm: () => {
      chrome.storage.local.get(["settings"], function (result) {
        const settings = result.settings || {};
        chrome.storage.local.clear(function () {
          chrome.storage.local.set({ settings: settings }, function () {
            Toast.success("All data has been cleared", 3000);
            chrome.runtime.sendMessage({ action: "clearTimeDataCache" });
          });
        });
      });
    },
  });
}

// Export data
function exportData() {
  const exportBtn = document.getElementById("export-data-btn");
  setButtonLoading(exportBtn, true);
  
  chrome.storage.local.get(["timeData"], function (result) {
    try {
      const timeData = result.timeData || {};
      const dataStr = JSON.stringify(timeData, null, 2);
      const dataUri =
        "data:application/json;charset=utf-8," + encodeURIComponent(dataStr);
      const exportFileDefaultName = `chronos-data-${getTodayString()}.json`;
      const linkElement = document.createElement("a");
      linkElement.setAttribute("href", dataUri);
      linkElement.setAttribute("download", exportFileDefaultName);
      linkElement.click();
      Toast.success("Data exported", 3000);
    } catch (error) {
      Toast.error("Export failed: " + error.message, 3000);
    } finally {
      setButtonLoading(exportBtn, false);
    }
  });
}

// Import data
function importData() {
  const fileInput = document.getElementById("import-file");
  const file = fileInput.files[0];
  const importBtn = document.getElementById("import-data-btn");

  if (!file) {
    Toast.error("Please select a file", 3000);
    return;
  }

  setButtonLoading(importBtn, true);
  
  const reader = new FileReader();

  reader.onload = function (e) {
    try {
      const importedData = JSON.parse(e.target.result);

      if (typeof importedData !== "object" || importedData === null) {
        throw new Error("Invalid data format.");
      }

      chrome.storage.local.get(["timeData"], function (result) {
        const currentData = result.timeData || {};
        const mergedData = { ...currentData };

        for (const domain in importedData) {
          if (mergedData[domain]) {
            mergedData[domain].totalTime =
              (mergedData[domain].totalTime || 0) +
              (importedData[domain].totalTime || 0);
            mergedData[domain].visits =
              (mergedData[domain].visits || 0) +
              (importedData[domain].visits || 0);
            mergedData[domain].lastVisit = Math.max(
              mergedData[domain].lastVisit || 0,
              importedData[domain].lastVisit || 0,
            );

            if (importedData[domain].daily) {
              if (!mergedData[domain].daily) mergedData[domain].daily = {};
              for (const date in importedData[domain].daily) {
                mergedData[domain].daily[date] =
                  (mergedData[domain].daily[date] || 0) +
                  importedData[domain].daily[date];
              }
            }
          } else {
            mergedData[domain] = importedData[domain];
          }
        }

        chrome.storage.local.set({ timeData: mergedData }, function () {
          setButtonLoading(importBtn, false);
          Toast.success("Data imported", 3000);
          chrome.runtime.sendMessage({
            action: "updateTimeDataCache",
            data: mergedData,
          });
        });
      });
    } catch (error) {
      setButtonLoading(importBtn, false);
      Toast.error("Import failed: " + error.message, 3000);
    }
  };

  reader.onerror = function () {
    setButtonLoading(importBtn, false);
    Toast.error("Import failed: unable to read file", 3000);
  };

  reader.readAsText(file);
}

// Initialize page
document.addEventListener("DOMContentLoaded", function () {
  loadOptions();
  chrome.storage.onChanged.addListener(handleStorageChange);
  window.addEventListener("unload", () => {
    chrome.storage.onChanged.removeListener(handleStorageChange);
  });

  document.getElementById("save-btn").addEventListener("click", saveOptions);
  document
    .getElementById("clear-data-btn")
    .addEventListener("click", clearAllData);
  document
    .getElementById("export-data-btn")
    .addEventListener("click", exportData);
  document
    .getElementById("import-data-btn")
    .addEventListener("click", importData);

  document
    .getElementById("theme-setting")
    .addEventListener("change", function () {
      // Live preview only; the choice is persisted when Save is pressed.
      applyTheme(this.value);
    });
});
