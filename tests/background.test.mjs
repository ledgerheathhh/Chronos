import test from "node:test";
import assert from "node:assert/strict";

// Exercise the actual worker listeners with a local clock and isolated storage.
async function worker(t, start = new Date(2026, 5, 1, 12), state = "active", load = async () => ({})) {
  let now = start.getTime();
  t.mock.method(Date, "now", () => now);
  const events = {};
  const event = (name) => ({ addListener(fn) { events[name] = fn; } });
  const tab = { id: 1, url: "https://example.org/" };
  const writes = [];
  globalThis.chrome = {
    tabs: {
      onActivated: event("activate"), onUpdated: event("update"),
      query: async () => [tab], get: async () => tab,
    },
    windows: { getLastFocused: async () => ({ focused: true }), onFocusChanged: event("focus"), onRemoved: event("remove"), WINDOW_ID_NONE: -1 },
    idle: { queryState: async () => state, onStateChanged: event("idle") },
    alarms: { onAlarm: event("alarm"), get: async () => ({}) },
    runtime: { onMessage: event("message"), onSuspend: event("suspend") },
    storage: { local: {
      get: load,
      set: async ({ timeData }) => writes.push(structuredClone(timeData)),
    } },
  };
  t.after(() => { delete globalThis.chrome; });
  await import(`../background.js?test=${encodeURIComponent(t.name)}`);
  await new Promise(setImmediate);
  return {
    events, writes,
    advance(ms) { now += ms; },
    alarm: () => events.alarm({ name: "chronos-persist" }),
    message: (action, params = {}) => new Promise((resolve) => {
      const handled = events.message({ action, domain: "example.org", ...params }, {}, resolve);
      assert.equal(handled, true);
    }),
  };
}

test("a visit spanning local midnight splits even sub-second portions", async (t) => {
  const w = await worker(t, new Date(2026, 5, 1, 23, 59, 59, 500));
  w.advance(2000);
  await w.events.focus(-1);
  const site = w.writes[0]["example.org"];
  assert.deepEqual(site.daily, { "2026-06-01": 500, "2026-06-02": 1500 });
  assert.equal(site.totalTime, 2000);
});

test("popup polls show elapsed time without writing or double counting", async (t) => {
  const w = await worker(t);
  w.advance(5000);
  assert.equal((await w.message("getSiteData")).siteData?.totalTime, 5000);
  w.advance(2000);
  assert.equal((await w.message("getTimeData")).timeData["example.org"].totalTime, 7000);
  assert.equal(w.writes.length, 0);
});

test("alarms save uninterrupted visits and skip unchanged data", async (t) => {
  const w = await worker(t);
  w.advance(60000);
  await w.alarm();
  await w.alarm();
  assert.equal(w.writes.length, 1);
  assert.equal(w.writes[0]["example.org"].totalTime, 60000);
});

test("clearing resets the active timer", async (t) => {
  const w = await worker(t);
  w.advance(30000);
  await w.message("clearTimeDataCache");
  w.advance(2000);
  await w.events.focus(-1);
  assert.equal(w.writes.at(-1)["example.org"].totalTime, 2000);
});

test("tab changes and unlock cannot resume tracking while unfocused", async (t) => {
  const w = await worker(t);
  w.advance(2000);
  await w.events.idle("locked");
  await w.events.activate({ tabId: 1 });
  w.advance(5000);
  await w.events.focus(-1);
  await w.events.idle("active");
  w.advance(5000);
  await w.events.suspend();
  assert.equal(w.writes.at(-1)["example.org"].totalTime, 2000);
  await w.events.focus(1);
  w.advance(3000);
  await w.events.suspend();
  assert.equal(w.writes.at(-1)["example.org"].totalTime, 5000);
});

test("a worker waking while locked waits for an active session", async (t) => {
  const w = await worker(t, undefined, "locked");
  w.advance(60000);
  await w.alarm();
  assert.equal(w.writes.length, 0);
  await w.events.idle("active");
  w.advance(2000);
  await w.alarm();
  assert.equal(w.writes[0]["example.org"].totalTime, 2000);
});

test("edits made during an in-flight write survive until the next alarm", async (t) => {
  const w = await worker(t);
  let finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  const save = chrome.storage.local.set;
  chrome.storage.local.set = (data) => {
    save(data);
    return pending;
  };
  w.advance(5000);
  const first = w.alarm();
  await new Promise(setImmediate);
  w.advance(2000);
  await w.message("getSiteData");
  finish();
  await first;
  await w.alarm();
  assert.equal(w.writes.at(-1)["example.org"].totalTime, 7000);
});

test("a tab event arriving during lock cannot cancel the pause", async (t) => {
  const w = await worker(t);
  w.advance(2000);
  await Promise.all([w.events.idle("locked"), w.events.activate({ tabId: 1 })]);
  w.advance(5000);
  await w.alarm();
  assert.equal(w.writes.at(-1)["example.org"].totalTime, 2000);
});

test("daily buckets follow calendar days through daylight saving changes", async (t) => {
  const start = new Date(2026, 2, 7, 23, 59, 59);
  const w = await worker(t, start);
  const elapsed = new Date(2026, 2, 9, 0, 0, 1) - start;
  w.advance(elapsed);
  await w.alarm();
  assert.deepEqual(w.writes[0]["example.org"].daily, {
    "2026-03-07": 1000,
    "2026-03-08": elapsed - 2000,
    "2026-03-09": 1000,
  });
});

test("ranking sends only visible rows and keeps the full order on expand", async (t) => {
  const w = await worker(t);
  const data = {};
  for (let i = 1; i <= 6; i++) {
    data[`s${i}.example`] = { totalTime: i * 1000, daily: {} };
  }
  await w.message("importTimeData", { data });
  const rows = Object.keys(data).reverse().map((domain) => ({ domain, time: data[domain].totalTime }));
  assert.deepEqual(await w.message("getRanking", { period: "all" }), {
    visible: rows.slice(0, 5), hasMore: true,
  });
  assert.deepEqual(await w.message("getRanking", { period: "all", expanded: true }), {
    visible: rows, hasMore: true,
  });
  assert.deepEqual(await w.message("getRanking", { period: "today" }), {
    visible: [], hasMore: false,
  });
});

test("history pruning runs again after import and when the cutoff advances", async (t) => {
  const w = await worker(t);
  const data = { "old.example": { daily: { "2020-01-01": 5, "2026-03-03": 10 } } };
  for (let i = 0; i < 2; i++) {
    await w.message("importTimeData", { data: structuredClone(data) });
    await w.alarm();
    assert.equal(w.writes.length, i + 1);
    assert.deepEqual(w.writes.at(-1)["old.example"].daily, { "2026-03-03": 10 * (i + 1) });
  }
  w.advance(86400000);
  await w.alarm();
  assert.deepEqual(w.writes.at(-1)["old.example"].daily, {});
});

test("imports merge unsaved time and serialize concurrent requests", async (t) => {
  const w = await worker(t);
  w.advance(5000);
  const data = { "example.org": { totalTime: 1000, visits: 1 } };
  const results = await Promise.all([w.message("importTimeData", { data }), w.message("importTimeData", { data })]);
  assert.deepEqual(results.map((r) => r.status), ["success", "success"]);
  assert.equal(w.writes.at(-1)["example.org"].totalTime, 7000);
  assert.equal((await w.message("getSiteData")).siteData.visits, 2);
});

test("failed imports and clears leave live data intact and never retry the failed action", async (t) => {
  const w = await worker(t);
  w.advance(5000);
  const save = chrome.storage.local.set;
  chrome.storage.local.set = async () => { throw new Error("write failed"); };
  assert.equal((await w.message("clearTimeDataCache")).status, "error");
  const data = { "example.org": { totalTime: 1000 } };
  assert.equal((await w.message("importTimeData", { data })).status, "error");
  chrome.storage.local.set = save;
  await w.alarm();
  assert.equal(w.writes.at(-1)["example.org"].totalTime, 5000);
});

test("invalid imports do not touch storage", async (t) => {
  const w = await worker(t);
  const response = await w.message("importTimeData", { data: { hello: null, foo: "bad" } });
  assert.equal(response.status, "error");
  assert.equal(w.writes.length, 0);
});

test("time tracked during an import survives its write", async (t) => {
  const w = await worker(t);
  let finish;
  const save = chrome.storage.local.set;
  chrome.storage.local.set = () => new Promise((resolve) => { finish = resolve; });
  const pending = w.message("importTimeData", { data: { "example.org": { totalTime: 1000 } } });
  await new Promise(setImmediate);
  w.advance(2000);
  await w.message("getSiteData");
  finish();
  await pending;
  chrome.storage.local.set = save;
  await w.alarm();
  assert.equal(w.writes.at(-1)["example.org"].totalTime, 3000);
});

test("a failed initial read cannot overwrite or export an empty snapshot", async (t) => {
  t.mock.method(console, "error", () => {});
  const w = await worker(t, undefined, undefined, async () => { throw new Error("read failed"); });
  w.advance(5000);
  await w.alarm();
  assert.equal((await w.message("importTimeData", { data: { a: { visits: 1 } } })).status, "error");
  assert.equal((await w.message("clearTimeDataCache")).status, "error");
  assert.ok((await w.message("getTimeData")).error);
  assert.equal(w.writes.length, 0);
});
