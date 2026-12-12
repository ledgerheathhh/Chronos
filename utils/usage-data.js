import { getTodayString } from "./utils.js";

export async function changeUsageData(action, data) {
  const response = await chrome.runtime.sendMessage({ action, data });
  if (response?.status !== "success") {
    throw new Error(response?.error || "The tracking service did not confirm the change.");
  }
}

export async function downloadUsageData() {
  const response = await chrome.runtime.sendMessage({ action: "getTimeData" });
  if (!response?.timeData) throw new Error(response?.error || "Usage data unavailable.");

  const blob = new Blob([JSON.stringify(response.timeData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = `chronos-data-${getTodayString()}.json`;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
