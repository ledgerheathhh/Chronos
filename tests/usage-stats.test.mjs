/**
 * Runtime unit tests for the usage statistics aggregation.
 *
 * This is the domain logic behind the popup ranking, so it is exercised with
 * fixed dates rather than whatever "today" happens to be when the suite runs.
 *
 * 2026-09-20 is a Sunday; the week containing it starts Monday 2026-09-14.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  getTimeForPeriod,
  paginateRankedRows,
  rankSitesByPeriod,
  sumDailySince,
} from "../utils/usage-stats.js";

const NOW = new Date(2026, 8, 20, 12, 0, 0);

function site(daily, totalTime = 0) {
  return { totalTime, visits: 1, lastVisit: 0, daily };
}

test("sumDailySince includes the boundary date and ignores earlier ones", () => {
  const data = site({ "2026-09-13": 100, "2026-09-14": 200, "2026-09-20": 300 });

  assert.equal(sumDailySince(data, "2026-09-14"), 500);
  assert.equal(sumDailySince(data, "2026-09-20"), 300);
  assert.equal(sumDailySince(data, "2026-09-21"), 0);
});

test("sumDailySince tolerates missing or malformed data", () => {
  assert.equal(sumDailySince(null, "2026-09-01"), 0);
  assert.equal(sumDailySince(undefined, "2026-09-01"), 0);
  assert.equal(sumDailySince({}, "2026-09-01"), 0);
  assert.equal(sumDailySince(site({}), "2026-09-01"), 0);
});

test("getTimeForPeriod resolves 'today' from the local date key", () => {
  const data = site({ "2026-09-19": 500, "2026-09-20": 700 });

  assert.equal(getTimeForPeriod(data, "today", NOW), 700);
});

test("getTimeForPeriod resolves week and month from their local boundaries", () => {
  const data = site({
    "2026-08-31": 400, // previous month
    "2026-09-01": 500, // first day of the month
    "2026-09-13": 100, // Sunday before the week containing NOW
    "2026-09-14": 200, // Monday, first day of that week
    "2026-09-20": 300,
  });

  assert.equal(getTimeForPeriod(data, "week", NOW), 500); // 200 + 300
  assert.equal(getTimeForPeriod(data, "month", NOW), 1100); // 500 + 100 + 200 + 300
});

test("getTimeForPeriod 'all' reads the lifetime total, not the daily buckets", () => {
  const data = site({ "2026-09-20": 700 }, 12_345);

  assert.equal(getTimeForPeriod(data, "all", NOW), 12_345);
});

test("getTimeForPeriod returns 0 for unknown periods and missing data", () => {
  assert.equal(getTimeForPeriod(site({ "2026-09-20": 700 }, 700), "yesterday", NOW), 0);
  assert.equal(getTimeForPeriod(null, "today", NOW), 0);
  assert.equal(getTimeForPeriod(undefined, "all", NOW), 0);
});

test("rankSitesByPeriod sorts descending and drops sites with no time", () => {
  const timeData = {
    "big.example": site({ "2026-09-20": 900 }, 900),
    "small.example": site({ "2026-09-20": 100 }, 100),
    "idle.example": site({ "2026-09-19": 5000 }, 5000),
  };

  assert.deepEqual(rankSitesByPeriod(timeData, "today", NOW), [
    { domain: "big.example", time: 900 },
    { domain: "small.example", time: 100 },
  ]);
});

test("rankSitesByPeriod breaks ties on domain name for a stable order", () => {
  const timeData = {
    "b.example": site({ "2026-09-20": 100 }, 100),
    "a.example": site({ "2026-09-20": 100 }, 100),
  };

  assert.deepEqual(
    rankSitesByPeriod(timeData, "today", NOW).map((row) => row.domain),
    ["a.example", "b.example"],
  );
});

test("rankSitesByPeriod tolerates empty or missing time data", () => {
  assert.deepEqual(rankSitesByPeriod(null, "today", NOW), []);
  assert.deepEqual(rankSitesByPeriod(undefined, "all", NOW), []);
  assert.deepEqual(rankSitesByPeriod({}, "all", NOW), []);
});

test("paginateRankedRows limits to maxVisible and reports whether more exist", () => {
  const rows = Array.from({ length: 8 }, (_, index) => ({
    domain: `s${index}.example`,
    time: 100 - index,
  }));

  const collapsed = paginateRankedRows(rows, { maxVisible: 5 });
  assert.equal(collapsed.visible.length, 5);
  assert.equal(collapsed.hasMore, true);

  const expanded = paginateRankedRows(rows, { expanded: true, maxVisible: 5 });
  assert.equal(expanded.visible.length, 8);
  assert.equal(expanded.hasMore, true);
});

test("paginateRankedRows hides the control when everything fits", () => {
  const result = paginateRankedRows([{ domain: "a.example", time: 1 }], {
    maxVisible: 5,
  });

  assert.equal(result.visible.length, 1);
  assert.equal(result.hasMore, false);
});

test("paginateRankedRows defaults to five visible rows", () => {
  const rows = Array.from({ length: 7 }, (_, index) => ({
    domain: `s${index}.example`,
    time: 1,
  }));

  assert.equal(paginateRankedRows(rows).visible.length, 5);
});

test("paginateRankedRows handles non-array input", () => {
  const result = paginateRankedRows(null);

  assert.deepEqual(result.visible, []);
  assert.equal(result.hasMore, false);
});
