/**
 * Runtime unit tests for the import/merge helpers.
 *
 * Import is the only place untrusted data enters chrome.storage.local, so the
 * sanitizer is exercised against the two shapes that used to corrupt the store:
 * a `__proto__` key in the JSON, and non-numeric counters.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  mergeTimeData,
  normalizeDomainEntry,
  sanitizeImportedTimeData,
} from "../utils/data-portability.js";

test("normalizeDomainEntry keeps a well formed entry intact", () => {
  const entry = normalizeDomainEntry({
    totalTime: 1200,
    visits: 3,
    lastVisit: 1_700_000_000_000,
    daily: { "2026-09-20": 700, "2026-09-19": 500 },
  });

  assert.deepEqual(entry, {
    totalTime: 1200,
    visits: 3,
    lastVisit: 1_700_000_000_000,
    daily: { "2026-09-20": 700, "2026-09-19": 500 },
  });
});

test("normalizeDomainEntry coerces non-numeric counters to zero", () => {
  // "0abc" used to be produced by string concatenation, and the popup then
  // rendered NaN for every period.
  const entry = normalizeDomainEntry({
    totalTime: "abc",
    visits: null,
    lastVisit: undefined,
    daily: { "2026-09-20": "900", "2026-09-19": 400 },
  });

  assert.equal(entry.totalTime, 0);
  assert.equal(entry.visits, 0);
  assert.equal(entry.lastVisit, 0);
  assert.deepEqual(entry.daily, { "2026-09-19": 400 });
});

test("normalizeDomainEntry drops non-date keys and negative values", () => {
  const entry = normalizeDomainEntry({
    totalTime: -5,
    visits: 1,
    lastVisit: 0,
    daily: {
      "2026-09-20": -100,
      "not-a-date": 500,
      "2026-9-2": 500,
      "2026-09-21": 0,
    },
  });

  assert.equal(entry.totalTime, 0);
  assert.deepEqual(entry.daily, {});
});

test("normalizeDomainEntry tolerates junk input", () => {
  for (const value of [null, undefined, 42, "text", true, []]) {
    assert.deepEqual(normalizeDomainEntry(value), {
      totalTime: 0,
      visits: 0,
      lastVisit: 0,
      daily: {},
    });
  }
});

test("sanitizeImportedTimeData refuses to swap the merged object's prototype", () => {
  // Assigning imported["__proto__"] through bracket notation used to hit the
  // Object.prototype setter and replace the prototype of the merged object,
  // making attacker-chosen keys resolve through it.
  const parsed = JSON.parse(
    '{"__proto__":{"polluted":"yes"},"good.example":{"totalTime":10}}',
  );
  const safe = sanitizeImportedTimeData(parsed);

  assert.deepEqual(Object.keys(safe), ["good.example"]);
  assert.equal(Object.getPrototypeOf(safe), Object.prototype);
  assert.equal(safe.polluted, undefined);
  assert.equal(safe.constructor, Object);
});

test("sanitizeImportedTimeData drops constructor and prototype keys", () => {
  const safe = sanitizeImportedTimeData({
    constructor: { totalTime: 1 },
    prototype: { totalTime: 1 },
    "ok.example": { totalTime: 1 },
  });

  assert.deepEqual(Object.keys(safe), ["ok.example"]);
});

test("sanitizeImportedTimeData returns an empty object for non-object input", () => {
  assert.deepEqual(sanitizeImportedTimeData(null), {});
  assert.deepEqual(sanitizeImportedTimeData("[]"), {});
  assert.deepEqual(sanitizeImportedTimeData([1, 2]), {});
});

test("mergeTimeData adds onto existing entries and unions daily buckets", () => {
  const merged = mergeTimeData(
    {
      "a.example": {
        totalTime: 100,
        visits: 1,
        lastVisit: 1000,
        daily: { "2026-09-20": 100 },
      },
    },
    {
      "a.example": {
        totalTime: 50,
        visits: 2,
        lastVisit: 5000,
        daily: { "2026-09-20": 40, "2026-09-21": 10 },
      },
    },
  );

  assert.deepEqual(merged["a.example"], {
    totalTime: 150,
    visits: 3,
    lastVisit: 5000,
    daily: { "2026-09-20": 140, "2026-09-21": 10 },
  });
});

test("mergeTimeData introduces domains that were not present", () => {
  const merged = mergeTimeData({}, { "new.example": { totalTime: 7, visits: 1 } });

  assert.deepEqual(merged["new.example"], {
    totalTime: 7,
    visits: 1,
    lastVisit: 0,
    daily: {},
  });
});

test("mergeTimeData tolerates a missing or malformed current dataset", () => {
  const imported = { "a.example": { totalTime: 10 } };

  for (const current of [null, undefined, "nope", 5]) {
    const merged = mergeTimeData(current, imported);
    assert.equal(merged["a.example"].totalTime, 10);
  }
});

test("mergeTimeData keeps every value numeric", () => {
  const merged = mergeTimeData(
    { "a.example": { totalTime: 5, visits: 1, daily: { "2026-09-20": 5 } } },
    { "a.example": { totalTime: "10", visits: "2", daily: { "2026-09-20": "5" } } },
  );

  assert.equal(merged["a.example"].totalTime, 5);
  assert.equal(merged["a.example"].visits, 1);
  assert.deepEqual(merged["a.example"].daily, { "2026-09-20": 5 });
});

test("mergeTimeData does not mutate its inputs", () => {
  const current = {
    "a.example": { totalTime: 100, visits: 1, lastVisit: 0, daily: { "2026-09-20": 100 } },
  };
  const imported = { "a.example": { totalTime: 50, visits: 1, daily: { "2026-09-20": 50 } } };

  mergeTimeData(current, imported);

  assert.equal(current["a.example"].totalTime, 100);
  assert.equal(imported["a.example"].totalTime, 50);
});

test("imports skip empty records, invalid dates and inherited keys", () => {
  const data = sanitizeImportedTimeData({
    hello: null, foo: "bad", junk: {}, empty: [], unrelated: { name: "abc" },
    bad: { totalTime: "10", daily: { "2026-02-30": 10 } },
    toString: { visits: 1 },
    localhost: { visits: 1 },
    "ok.example": { daily: { "2024-02-29": 5 } },
  });
  assert.deepEqual(Object.keys(data), ["localhost", "ok.example"]);
});

test("the options client requires explicit worker confirmation", async (t) => {
  const { changeUsageData } = await import("../utils/usage-data.js");
  globalThis.chrome = { runtime: {} };
  t.after(() => { delete globalThis.chrome; });
  for (const action of ["clearTimeDataCache", "importTimeData"]) {
    chrome.runtime.sendMessage = async () => undefined;
    await assert.rejects(changeUsageData(action), /did not confirm/);
    chrome.runtime.sendMessage = async () => ({ status: "error", error: "write failed" });
    await assert.rejects(changeUsageData(action), /write failed/);
    chrome.runtime.sendMessage = async () => { throw new Error("offline"); };
    await assert.rejects(changeUsageData(action), /offline/);
    chrome.runtime.sendMessage = async () => ({ status: "success" });
    await changeUsageData(action);
  }
});
