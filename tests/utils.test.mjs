/**
 * Runtime unit tests for the shared helpers in utils/utils.js.
 *
 * These are real behavioural assertions, unlike tests/ui-optimization.test.mjs
 * which only pattern-matches the source text. Everything here is pure: no DOM
 * and no chrome.* API is touched, so the module can be imported under Node.
 *
 * Run with: node --test tests/
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  extractDomain,
  formatTime,
  getLocalDateString,
  getStartOfMonth,
  getStartOfWeek,
  getTodayString,
} from "../utils/utils.js";

test("getLocalDateString reads local calendar components, not UTC", () => {
  // These dates are built from local components, so the expected string holds
  // in every timezone. A UTC-based implementation would fail for any timezone
  // offset from UTC at these instants.
  assert.equal(getLocalDateString(new Date(2026, 0, 1, 0, 0, 0)), "2026-01-01");
  assert.equal(getLocalDateString(new Date(2026, 8, 20, 23, 59, 59)), "2026-09-20");
  assert.equal(getLocalDateString(new Date(2026, 11, 31, 23, 30, 0)), "2026-12-31");
});

test("getLocalDateString zero-pads single-digit months and days", () => {
  assert.equal(getLocalDateString(new Date(2026, 2, 5)), "2026-03-05");
  assert.equal(getLocalDateString(new Date(2026, 9, 9)), "2026-10-09");
});

test("getTodayString agrees with getLocalDateString for the current instant", () => {
  assert.equal(getTodayString(), getLocalDateString(new Date()));
  assert.match(getTodayString(), /^\d{4}-\d{2}-\d{2}$/);
});

test("getStartOfWeek returns the Monday of the local week", () => {
  // 2026-09-20 is a Sunday, so its week starts on Monday 2026-09-14.
  assert.equal(getStartOfWeek(new Date(2026, 8, 20)), "2026-09-14");
  // A Monday is the start of its own week.
  assert.equal(getStartOfWeek(new Date(2026, 8, 14)), "2026-09-14");
  // Saturday belongs to the week that opened on the previous Monday.
  assert.equal(getStartOfWeek(new Date(2026, 8, 19)), "2026-09-14");
  // The following Sunday rolls over to the next Monday.
  assert.equal(getStartOfWeek(new Date(2026, 8, 27)), "2026-09-21");
});

test("getStartOfWeek rolls back across a month boundary", () => {
  // 2026-10-01 is a Thursday, so its week starts on Monday 2026-09-28.
  assert.equal(getStartOfWeek(new Date(2026, 9, 1)), "2026-09-28");
  // 2027-01-01 is a Friday, so its week starts on Monday 2026-12-28.
  assert.equal(getStartOfWeek(new Date(2027, 0, 1)), "2026-12-28");
});

test("getStartOfMonth returns the first day of the local month", () => {
  assert.equal(getStartOfMonth(new Date(2026, 8, 20)), "2026-09-01");
  assert.equal(getStartOfMonth(new Date(2026, 0, 1)), "2026-01-01");
  assert.equal(getStartOfMonth(new Date(2026, 11, 31)), "2026-12-01");
});

test("formatTime renders compact and detailed modes distinctly", () => {
  assert.equal(formatTime(1000, true), "1s");
  assert.equal(formatTime(1000, false), "1s");

  assert.equal(formatTime(90_000, true), "1m");
  assert.equal(formatTime(90_000, false), "1m 30s");

  assert.equal(formatTime(5_445_000, true), "1h 30m");
  assert.equal(formatTime(5_445_000, false), "1h 30m 45s");
});

test("formatTime defaults to the detailed mode", () => {
  assert.equal(formatTime(90_000), "1m 30s");
});

test("formatTime renders a real zero as 0s but clamps sub-second durations", () => {
  // A true zero means nothing was recorded. Clamping it to "1s" made the popup
  // claim a second of use on a site with no activity in the selected period.
  assert.equal(formatTime(0), "0s");
  assert.equal(formatTime(0, true), "0s");

  // A positive duration under a second still rounds up, so a tracked visit
  // never displays as zero.
  assert.equal(formatTime(1), "1s");
  assert.equal(formatTime(999), "1s");
});

test("formatTime treats malformed input as zero rather than NaN", () => {
  assert.equal(formatTime(undefined), "0s");
  assert.equal(formatTime(null), "0s");
  assert.equal(formatTime(NaN), "0s");
  assert.equal(formatTime(-1), "0s");
});

test("extractDomain returns the hostname, or null when unparseable", () => {
  assert.equal(extractDomain("https://www.example.com/path?q=1"), "www.example.com");
  assert.equal(extractDomain(null), null);
  assert.equal(extractDomain(""), null);
  assert.equal(extractDomain(undefined), null);
});

test("extractDomain buckets by hostname, so the port is not part of the key", () => {
  // URL.hostname drops the port. This is intentional: one site served on
  // several ports shares a single bucket. The consequence is that different
  // localhost dev servers are merged under "localhost".
  assert.equal(extractDomain("http://localhost:3000/"), "localhost");
  assert.equal(extractDomain("http://localhost:5173/"), "localhost");
  assert.equal(extractDomain("https://example.com:8443/x"), "example.com");
});
