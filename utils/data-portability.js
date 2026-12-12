/**
 * Import/merge helpers for the exported `timeData` payload.
 *
 * Import is the only path where data crosses a trust boundary into
 * `chrome.storage.local`: the file comes from the user's disk and was never
 * validated. The previous inline merge assigned each incoming entry straight
 * into the cache, which had two failure modes:
 *
 *  - a `"__proto__"` key in the JSON went through the `Object.prototype`
 *    setter and replaced the merged object's prototype, making keys such as
 *    `polluted` resolve through the injected object;
 *  - a non-numeric `totalTime` / `daily` value (hand-edited or truncated file)
 *    turned the `+=` accumulations into string concatenation, and the popup
 *    then rendered NaN.
 *
 * Everything here is pure and DOM/chrome free so it can be unit tested.
 */

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Assigning these through bracket notation has effects beyond adding a key:
// `__proto__` hits the prototype setter, `constructor` / `prototype` shadow
// well known properties downstream.
function isSafeKey(domain) {
  return domain.trim() !== "" && domain !== "prototype" && !Object.hasOwn(Object.prototype, domain);
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toCount(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

/**
 * Coerce one raw domain entry into the stored shape.
 * @param {unknown} raw
 * @returns {{totalTime: number, visits: number, lastVisit: number, daily: Record<string, number>}}
 */
export function normalizeDomainEntry(raw) {
  const entry = { totalTime: 0, visits: 0, lastVisit: 0, daily: {} };
  if (!isPlainObject(raw)) return entry;

  entry.totalTime = toCount(raw.totalTime);
  entry.visits = toCount(raw.visits);
  entry.lastVisit = toCount(raw.lastVisit);

  if (isPlainObject(raw.daily)) {
    for (const date of Object.keys(raw.daily)) {
      if (!DATE_KEY_PATTERN.test(date)) continue;
      const stamp = Date.parse(date);
      if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== date) continue;

      const value = toCount(raw.daily[date]);
      if (value > 0) entry.daily[date] = value;
    }
  }

  return entry;
}

/**
 * Drop anything unusable from a parsed export before it reaches storage.
 * @param {unknown} raw parsed JSON
 * @returns {Record<string, object>} a plain object with only safe domain keys
 */
export function sanitizeImportedTimeData(raw) {
  const safe = {};
  if (!isPlainObject(raw)) return safe;

  for (const domain of Object.keys(raw)) {
    if (!isSafeKey(domain)) continue;
    const entry = normalizeDomainEntry(raw[domain]);
    if (entry.totalTime || entry.visits || Object.keys(entry.daily).length) {
      safe[domain] = entry;
    }
  }

  return safe;
}

/**
 * Merge a sanitized import onto the existing dataset.
 *
 * Merging is additive by design — importing an export onto data that already
 * contains it sums both copies. That is a documented data-semantics choice, not
 * a defect; this function only guarantees the arithmetic stays numeric.
 * @param {unknown} current existing timeData
 * @param {Record<string, object>} imported output of sanitizeImportedTimeData
 * @returns {Record<string, object>}
 */
export function mergeTimeData(current, imported) {
  const merged = {};

  if (isPlainObject(current)) {
    for (const domain of Object.keys(current)) {
      if (!isSafeKey(domain)) continue;
      merged[domain] = normalizeDomainEntry(current[domain]);
    }
  }

  const incoming = isPlainObject(imported) ? imported : {};

  for (const domain of Object.keys(incoming)) {
    if (!isSafeKey(domain)) continue;

    const addition = normalizeDomainEntry(incoming[domain]);
    const entry = merged[domain];

    if (!entry) {
      merged[domain] = addition;
      continue;
    }

    entry.totalTime += addition.totalTime;
    entry.visits += addition.visits;
    entry.lastVisit = Math.max(entry.lastVisit, addition.lastVisit);

    for (const date of Object.keys(addition.daily)) {
      entry.daily[date] = (entry.daily[date] || 0) + addition.daily[date];
    }
  }

  return merged;
}
