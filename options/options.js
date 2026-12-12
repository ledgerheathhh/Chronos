import { applyTheme } from "../utils/utils.js";
import { Modal, Toast, promoteDeferredStylesheets } from "../utils/ui-components.js";
import { changeUsageData, downloadUsageData } from "../utils/usage-data.js";

// Promote the deferred third-party stylesheets before anything else runs. Both
// CDNs are contacted only for glyphs and the Sora font, and neither may block
// the settings page from painting.
promoteDeferredStylesheets();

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
    if (chrome.runtime.lastError) {
      setButtonLoading(saveBtn, false);
      Toast.error("Could not save: " + chrome.runtime.lastError.message, 3000);
      return;
    }

    const settings = result.settings || {};
    settings.timeFormat = timeFormat;
    settings.theme = themeSetting;

    chrome.storage.local.set({ settings: settings }, function () {
      setButtonLoading(saveBtn, false);

      if (chrome.runtime.lastError) {
        Toast.error("Could not save: " + chrome.runtime.lastError.message, 3000);
        return;
      }

      Toast.success("Settings saved", 3000);
      applyTheme(themeSetting);
      // Other pages pick this up via chrome.storage.onChanged.
    });
  });
}

// Load settings
function loadOptions() {
  chrome.storage.local.get(["settings"], function (result) {
    if (chrome.runtime.lastError) {
      Toast.error(
        "Could not load settings: " + chrome.runtime.lastError.message,
        4000,
      );
      return;
    }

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
    onConfirm: async () => {
      try {
        await changeUsageData("clearTimeDataCache");
        Toast.success("All data has been cleared", 3000);
      } catch (error) {
        Toast.error("Could not clear data: " + error.message, 3000);
      }
    },
  });
}

async function exportData() {
  const exportBtn = document.getElementById("export-data-btn");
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

async function importData() {
  const file = document.getElementById("import-file").files[0];
  const importBtn = document.getElementById("import-data-btn");
  if (!file) {
    Toast.error("Please select a file", 3000);
    return;
  }

  setButtonLoading(importBtn, true);
  try {
    await changeUsageData("importTimeData", JSON.parse(await file.text()));
    Toast.success("Data imported", 3000);
  } catch (error) {
    Toast.error("Import failed: " + error.message, 3000);
  } finally {
    setButtonLoading(importBtn, false);
  }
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
