/**
 * Shared utility functions for Chronos extension
 */

/**
 * Extract domain from URL
 * @param {string} url
 * @returns {string|null}
 */
export function extractDomain(url) {
  if (!url) return null;
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch (e) {
    console.error("URL parsing error:", e);
    return null;
  }
}

/**
 * Format time (convert milliseconds to readable format)
 *
 * A real zero means "nothing was recorded", which is not the same statement as
 * "a visit shorter than a second". Only positive durations are clamped up, so a
 * site with no activity today reads "0s" instead of claiming a second of use.
 * @param {number} milliseconds
 * @param {boolean} [compact] true = "1h 30m" / "30m" / "45s"; false = always include seconds
 * @returns {string}
 */
export function formatTime(milliseconds, compact = false) {
  if (!(milliseconds > 0)) return "0s"; // Absent or malformed input
  if (milliseconds < 1000) return "1s"; // Minimum display for a real visit

  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (compact) {
    if (hours > 0) return `${hours}h ${minutes % 60}m`;
    if (minutes > 0) return `${minutes}m`;
    return `${seconds}s`;
  }

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  } else {
    return `${seconds}s`;
  }
}

/**
 * Format a Date as YYYY-MM-DD using its LOCAL calendar components.
 * Never use toISOString() for date keys: it converts to UTC first and
 * shifts the day boundary for every timezone east or west of UTC.
 * @param {Date} [date]
 * @returns {string}
 */
export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Get today's date string (YYYY-MM-DD) in local time
 * @returns {string}
 */
export function getTodayString() {
  return getLocalDateString(new Date());
}

/**
 * Get the first day (Monday) of the week containing `date`, as a local date string.
 * @param {Date} [date]
 * @returns {string}
 */
export function getStartOfWeek(date = new Date()) {
  const dayOfWeek = date.getDay() || 7; // Sunday (0) counts as the 7th day
  const start = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - dayOfWeek + 1,
  );
  return getLocalDateString(start);
}

/**
 * Get the first day of the month containing `date`, as a local date string.
 * @param {Date} [date]
 * @returns {string}
 */
export function getStartOfMonth(date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  return getLocalDateString(start);
}

/**
 * Apply theme based on settings
 * @param {string} theme
 */
export function applyTheme(theme) {
  // Remove any existing theme classes
  document.body.classList.remove("dark-theme", "theme-system");

  // Apply the selected theme
  if (theme === "dark") {
    document.body.classList.add("dark-theme");
  } else if (theme === "system") {
    document.body.classList.add("theme-system");
  }
  // For 'light' theme, no class is needed as it's the default
}
