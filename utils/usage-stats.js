/**
 * Usage statistics aggregation for Chronos.
 *
 * Kept out of the popup so the period maths is unit-testable without a DOM or
 * the chrome.* APIs. Every date boundary comes from utils.js and is therefore
 * local, matching the daily keys written by background.js.
 */
import {
  getLocalDateString,
  getStartOfWeek,
  getStartOfMonth,
} from "./utils.js";

export const PERIODS = ["today", "week", "month", "all"];

/**
 * Sum the daily buckets on or after `sinceDate` (inclusive).
 * Daily keys are YYYY-MM-DD, so lexicographic comparison is chronological.
 * @param {{daily?: Record<string, number>}|null|undefined} siteData
 * @param {string} sinceDate
 * @returns {number}
 */
export function sumDailySince(siteData, sinceDate) {
  if (!siteData || !siteData.daily) return 0;

  let total = 0;
  for (const date in siteData.daily) {
    if (date >= sinceDate) total += siteData.daily[date];
  }
  return total;
}

/**
 * Tracked time for a single site over a period.
 * @param {{totalTime?: number, daily?: Record<string, number>}|null|undefined} siteData
 * @param {string} period one of PERIODS
 * @param {Date} [now] injectable for tests
 * @returns {number} milliseconds
 */
export function getTimeForPeriod(siteData, period, now = new Date()) {
  if (!siteData) return 0;

  switch (period) {
    case "today":
      return siteData.daily ? siteData.daily[getLocalDateString(now)] || 0 : 0;
    case "week":
      return sumDailySince(siteData, getStartOfWeek(now));
    case "month":
      return sumDailySince(siteData, getStartOfMonth(now));
    case "all":
      return siteData.totalTime || 0;
    default:
      return 0;
  }
}

/**
 * Rank every site by tracked time for the period, highest first.
 * Sites with no time in the period are dropped. Ties break on domain name so
 * the order stays stable between renders.
 * @param {Record<string, object>|null|undefined} timeData
 * @param {string} period
 * @param {Date} [now]
 * @returns {Array<{domain: string, time: number}>}
 */
export function rankSitesByPeriod(timeData, period, now = new Date()) {
  const rows = [];

  for (const domain in timeData || {}) {
    const time = getTimeForPeriod(timeData[domain], period, now);
    if (time > 0) rows.push({ domain, time });
  }

  rows.sort((a, b) => b.time - a.time || a.domain.localeCompare(b.domain));
  return rows;
}

/**
 * Decide which ranked rows to show and whether a "show more" control is needed.
 * @param {Array<{domain: string, time: number}>} rows
 * @param {{expanded?: boolean, maxVisible?: number}} [options]
 * @returns {{visible: Array<object>, hasMore: boolean}}
 */
export function paginateRankedRows(rows, { expanded = false, maxVisible = 5 } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const limit = Math.max(0, maxVisible);

  return {
    visible: expanded ? list : list.slice(0, limit),
    hasMore: list.length > limit,
  };
}
