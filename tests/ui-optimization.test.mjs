import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function readProjectFile(path) {
  return readFileSync(resolve(rootDir, path), "utf8");
}

function definedCssVariables(css) {
  return new Set(
    Array.from(css.matchAll(/--([a-zA-Z0-9-]+)\s*:/g), ([, name]) => `--${name}`),
  );
}

function referencedCssVariables(css) {
  return new Set(
    Array.from(css.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g), ([, name]) => name),
  );
}

function localStylesheetHrefs(html) {
  return Array.from(html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g), ([tag]) => {
    const href = tag.match(/\bhref=["']([^"']+)["']/);
    return href ? href[1] : null;
  }).filter((href) => href && !href.startsWith("http"));
}

test("shared.css defines every design token used by popup and options styles", () => {
  const sharedVariables = definedCssVariables(readProjectFile("styles/shared.css"));
  const pageReferences = new Set([
    ...referencedCssVariables(readProjectFile("popup/popup.css")),
    ...referencedCssVariables(readProjectFile("options/options.css")),
  ]);

  const missingVariables = Array.from(pageReferences)
    .filter((name) => !sharedVariables.has(name))
    .sort();

  assert.deepEqual(missingVariables, []);
});

test("shared stylesheet loads before page-specific CSS and pages do not redefine tokens inline", () => {
  const pages = [
    { path: "popup/popup.html", pageCss: "popup.css" },
    { path: "options/options.html", pageCss: "options.css" },
  ];

  for (const page of pages) {
    const html = readProjectFile(page.path);
    const hrefs = localStylesheetHrefs(html);

    assert.ok(
      hrefs.indexOf("../styles/shared.css") < hrefs.indexOf(page.pageCss),
      `${page.path} must load shared.css before ${page.pageCss}`,
    );

    const inlineTokenDefinitions = Array.from(
      html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g),
      ([, css]) => Array.from(definedCssVariables(css)),
    ).flat();

    assert.deepEqual(inlineTokenDefinitions, [], `${page.path} must not redefine shared CSS tokens inline`);
  }
});

test("loading styles cover extension button classes and disabled state", () => {
  const sharedCss = readProjectFile("styles/shared.css");

  assert.match(sharedCss, /\.primary-btn\.loading/);
  assert.match(sharedCss, /\.danger-btn\.loading/);
  assert.match(sharedCss, /\.btn-icon\.loading/);
  assert.match(sharedCss, /\.primary-btn:disabled/);
  assert.match(sharedCss, /border-top-color:\s*transparent/);
});

test("popup export action shows loading feedback and a success toast", () => {
  const popupJs = readProjectFile("popup/popup.js");

  assert.match(popupJs, /import\s+\{[^}]*Toast[^}]*\}\s+from\s+"..\/utils\/ui-components\.js"/s);
  assert.match(popupJs, /setButtonLoading\(exportBtn,\s*true\)/);
  assert.match(popupJs, /setButtonLoading\(exportBtn,\s*false\)/);
  assert.match(popupJs, /button\.disabled\s*=\s*isLoading/);
  assert.match(popupJs, /Toast\.success\(["']Data exported["']/);
});

test("popup fallback icons resolve to the shared extension icons directory", () => {
  const popupJs = readProjectFile("popup/popup.js");

  assert.doesNotMatch(popupJs, /["']icons\/icon48\.png["']/);
  assert.match(popupJs, /["']\.\.\/icons\/icon48\.png["']/);
});

test("modal component is labelled and keyboard accessible", () => {
  const uiComponents = readProjectFile("utils/ui-components.js");

  assert.match(uiComponents, /aria-labelledby=/);
  assert.match(uiComponents, /tabindex=["']-1["']/);
  assert.match(uiComponents, /addEventListener\(["']keydown["']/);
  assert.match(uiComponents, /Escape/);
  assert.match(uiComponents, /\.focus\(\)/);
});

test("period aggregation uses local date boundaries", () => {
  const popupJs = readProjectFile("popup/popup.js");
  const usageStatsJs = readProjectFile("utils/usage-stats.js");

  // The worker delegates the period maths to the shared module.
  assert.match(
    readProjectFile("background.js"),
    /import\s+\{[\s\S]*?rankSitesByPeriod[\s\S]*?\}\s+from\s+"\.\/utils\/usage-stats\.js"/,
  );
  // ...and no source file derives a date key from UTC.
  assert.doesNotMatch(popupJs, /toISOString/);
  assert.doesNotMatch(usageStatsJs, /toISOString/);
  assert.match(usageStatsJs, /getStartOfWeek/);
  assert.match(usageStatsJs, /getStartOfMonth/);
});

test("popup honours the time format setting instead of hardcoding compact", () => {
  const popupJs = readProjectFile("popup/popup.js");

  assert.match(popupJs, /settings\.timeFormat/);
  assert.match(popupJs, /timeFormatSetting/);
  assert.doesNotMatch(popupJs, /formatTime\([^,)]+,\s*true\)/);
});

test("theme sync relies on storage changes rather than a runtime message", () => {
  for (const path of ["popup/popup.js", "options/options.js"]) {
    assert.doesNotMatch(
      readProjectFile(path),
      /action:\s*["']themeChanged["']/,
      `${path} must not send the unhandled themeChanged message`,
    );
  }
});

test("background reuses the shared local date helper", () => {
  const backgroundJs = readProjectFile("background.js");

  assert.match(backgroundJs, /from\s+"\.\/utils\/utils\.js"/);
  assert.match(backgroundJs, /getLocalDateString/);
  assert.doesNotMatch(backgroundJs, /function\s+getLocalDateString/);
});

test("shared.css no longer ships the retired status-message styles", () => {
  const sharedCss = readProjectFile("styles/shared.css");

  assert.doesNotMatch(sharedCss, /\.status-message/);
  assert.doesNotMatch(sharedCss, /@keyframes fadeIn/);
});

test("popup wires the shared empty and error states", () => {
  const popupJs = readProjectFile("popup/popup.js");

  assert.match(
    popupJs,
    /import\s+\{[^}]*EmptyState[^}]*\}\s+from\s+"\.\.\/utils\/ui-components\.js"/s,
  );
  assert.match(popupJs, /EmptyState\.show\(/);
  assert.match(popupJs, /ErrorState\.show\(/);
  // The placeholder div this replaced had no CSS rule anywhere in the project.
  assert.doesNotMatch(popupJs, /class="no-data"/);
});

test("error state does not rely on inline event handler attributes", () => {
  const uiComponents = readProjectFile("utils/ui-components.js");

  // Manifest V3 extension pages run under script-src 'self', which blocks
  // onclick="" attributes outright, and a handler string cannot reach module
  // scope anyway. Interactive controls must be wired with addEventListener.
  assert.doesNotMatch(uiComponents, /onclick\s*=\s*["']/);
  assert.match(uiComponents, /addEventListener\(["']click["']/);
  // .btn / .btn-primary live in shared.css, which both pages load.
  // .primary-btn is only defined in options.css, so a state block rendered in
  // the popup would come out unstyled.
  assert.doesNotMatch(uiComponents, /className = ['"]primary-btn['"]/);
  assert.match(uiComponents, /className = ['"]btn btn-primary['"]/);
});

test("favicon lookups are cached per popup session", () => {
  const popupJs = readProjectFile("popup/popup.js");

  assert.match(popupJs, /const faviconCache = new Map\(\)/);
  assert.match(popupJs, /faviconCache\.get\(/);
  assert.match(popupJs, /faviconCache\.set\(/);
  // The probe timeout must be cleared, otherwise it fires after every success.
  assert.match(popupJs, /clearTimeout\(/);
});

test("background persists defensively and degrades on quota errors", () => {
  const backgroundJs = readProjectFile("background.js");

  assert.match(backgroundJs, /isQuotaError/);
  assert.match(backgroundJs, /MIN_RETENTION_DAYS/);
  // isDirty must survive a failed write so the next alarm retries.
  assert.doesNotMatch(backgroundJs, /const RETENTION_DAYS/);
  assert.match(backgroundJs, /let retentionDays/);
});

/* ---------------------------------------------------------------------------
 * Guards added by the architecture review. Each one pins a defect that was
 * found by reading the source rather than by a failing behaviour test.
 * ------------------------------------------------------------------------- */

/** Extract the declaration block of a single CSS rule. */
function cssRuleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(
    new RegExp(`(?:^|[},])\\s*${escaped}\\s*\\{([^}]*)\\}`),
  );
  return match ? match[1] : "";
}

test("primary button fills use theme tokens so dark mode stays legible", () => {
  const sharedCss = readProjectFile("styles/shared.css");

  for (const selector of [".btn-primary", ".btn:hover"]) {
    const body = cssRuleBody(sharedCss, selector);
    assert.notEqual(body, "", `${selector} rule not found in shared.css`);

    // --primary-color resolves to #f9fafb in the dark theme, so pairing it with
    // `color: white` painted white on near-white (a 1.05:1 contrast ratio).
    assert.doesNotMatch(
      body,
      /color:\s*white/i,
      `${selector} must not hardcode white on a themed fill`,
    );
    assert.match(
      body,
      /--primary-btn-/,
      `${selector} must go through the --primary-btn-* tokens`,
    );
  }
});

test("shared.css references no design token that it does not define", () => {
  const sharedCss = readProjectFile("styles/shared.css");
  const defined = definedCssVariables(sharedCss);

  // --surface-bg was referenced with a hardcoded light-mode fallback but never
  // defined, so the skeleton shimmer stayed bright in the dark theme.
  const missing = Array.from(referencedCssVariables(sharedCss))
    .filter((name) => !defined.has(name))
    .sort();

  assert.deepEqual(missing, []);
});

test("the persistence alarm is created only when it is absent", () => {
  const backgroundJs = readProjectFile("background.js");

  // chrome.alarms.create() replaces an alarm that already exists, resetting its
  // schedule. This worker is restarted by every tab switch and focus change, so
  // re-creating the alarm on each start kept pushing the next fire past the
  // point where the worker was torn down again.
  assert.match(backgroundJs, /chrome\.alarms\.get\(PERSISTENCE_ALARM_NAME\)/);
  assert.doesNotMatch(backgroundJs, /function initializePersistenceAlarm/);
  // The alarm must be set up synchronously at module scope, not after an await.
  assert.match(backgroundJs, /^ensurePersistenceAlarm\(\);$/m);
});

test("message handlers wait for the stored snapshot before answering", () => {
  const backgroundJs = readProjectFile("background.js");

  // A message that wakes a suspended worker is delivered before the top level
  // await settles. Answering from the still-empty cache rendered a popup with
  // zeroed stats and an empty ranking on the first open after suspension.
  assert.match(backgroundJs, /let initializationPromise/);
  assert.match(backgroundJs, /initializationPromise\.then\(/);
  assert.match(backgroundJs, /initializationPromise = initializeBackgroundScript\(\)/);
});

test("background initialization cannot abort before the alarm exists", () => {
  const backgroundJs = readProjectFile("background.js");

  // The storage read used to be unguarded and ran before the alarm was created,
  // so a rejection meant the alarm was never set up and nothing was ever
  // persisted for the lifetime of that worker.
  assert.match(backgroundJs, /async function initializeBackgroundScript\(\)/);
  assert.match(backgroundJs, /failed to load stored time data/);
});

test("the popup poll requests one domain instead of the whole dataset", () => {
  const backgroundJs = readProjectFile("background.js");
  const popupJs = readProjectFile("popup/popup.js");

  assert.match(backgroundJs, /case "getSiteData":/);
  assert.match(popupJs, /action: "getSiteData"/);

  assert.match(backgroundJs, /case "getRanking":/);
  assert.match(popupJs, /action: "getRanking"/);
  assert.doesNotMatch(popupJs, /action: "getTimeData"/);
});

test("the options page waits for the worker to import and clear usage data", () => {
  const optionsJs = readProjectFile("options/options.js");
  assert.doesNotMatch(optionsJs, /storage\.local\.(clear|remove)\(|storage\.local\.set\(\{ timeData/);
  assert.match(optionsJs, /await changeUsageData\("clearTimeDataCache"/);
  assert.match(optionsJs, /await changeUsageData\("importTimeData"/);
});

test("chrome.storage callbacks in options.js check chrome.runtime.lastError", () => {
  const optionsJs = readProjectFile("options/options.js");

  // A rejected storage call was previously indistinguishable from success, so
  // failures reported "Settings saved" / "Data imported".
  const checks = optionsJs.match(/chrome\.runtime\.lastError/g) || [];
  assert.ok(checks.length >= 4, `expected lastError guards, found ${checks.length}`);
});

test("manifest pins a minimum Chrome version and drops the redundant permission", () => {
  const manifest = JSON.parse(readProjectFile("manifest.json"));

  assert.ok(
    Number(manifest.minimum_chrome_version) >= 111,
    "manifest must declare minimum_chrome_version",
  );
  // activeTab grants host access on a user gesture. Nothing here injects
  // scripts, and `tabs` already provides tab.url.
  assert.ok(!manifest.permissions.includes("activeTab"));
});

test("both extension pages load the same Font Awesome version", () => {
  const versions = ["popup/popup.html", "options/options.html"].map((path) => {
    const match = readProjectFile(path).match(/font-awesome\/([\d.]+)\//);
    return match ? match[1] : null;
  });

  assert.ok(versions[0], "popup.html must load Font Awesome");
  assert.equal(versions[0], versions[1], "the two pages pin different versions");
});

test("loading states build DOM instead of interpolating markup", () => {
  const uiComponents = readProjectFile("utils/ui-components.js");

  // showSpinner interpolated a caller supplied message straight into innerHTML,
  // and showSkeleton hardcoded the light-mode skeleton grey.
  assert.doesNotMatch(uiComponents, /element\.innerHTML\s*=/);
  assert.match(uiComponents, /label\.textContent = message/);
});

test("both pages export a live snapshot through the shared Blob download", () => {
  for (const path of ["popup/popup.js", "options/options.js"]) {
    assert.match(readProjectFile(path), /await downloadUsageData\(\)/);
  }
  const download = readProjectFile("utils/usage-data.js");
  assert.match(download, /action: "getTimeData"/);
  assert.match(download, /URL\.createObjectURL\(/);
});

/* ---------------------------------------------------------------------------
 * Popup latency guards.
 *
 * The popup document is built from scratch on every click, so everything on its
 * critical path is paid in full each time: two third-party CDNs, an extra round
 * trip inside the worker, and a network fetch per icon. These pin the fixes.
 * ------------------------------------------------------------------------- */

test("no extension page loads a render-blocking third-party stylesheet", () => {
  // A normal remote stylesheet link to fonts.googleapis.com left the popup
  // window blank until the CDN answered, which reads as "the popup takes
  // forever to open". Remote stylesheets now ship with media="print" and are
  // promoted from the page module — the CSP-safe form of the async-CSS pattern,
  // since MV3 blocks the inline onload="" attribute it usually relies on.
  for (const path of ["popup/popup.html", "options/options.html"]) {
    const remoteStylesheets = Array.from(
      readProjectFile(path).matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g),
      ([tag]) => tag,
    ).filter((tag) => /href=["']https?:/.test(tag));

    assert.ok(
      remoteStylesheets.length > 0,
      `${path} is expected to load a remote stylesheet`,
    );

    remoteStylesheets.forEach((tag) => {
      assert.match(
        tag,
        /media=["']print["']/,
        `${path} loads a render-blocking remote stylesheet: ${tag.replace(/\s+/g, " ")}`,
      );
    });
  }
});

test("both pages promote the deferred stylesheets", () => {
  // media="print" alone would leave every glyph and the Sora font permanently
  // unstyled, so each page script has to promote both links.
  for (const path of ["popup/popup.js", "options/options.js"]) {
    const source = readProjectFile(path);

    assert.match(source, /promoteDeferredStylesheets\(\)/, `${path} must promote them`);
    assert.match(
      source,
      /import\s+\{[^}]*promoteDeferredStylesheets[^}]*\}\s+from\s+"\.\.\/utils\/ui-components\.js"/s,
      `${path} must import the shared helper`,
    );
  }

  const uiComponents = readProjectFile("utils/ui-components.js");
  assert.match(uiComponents, /font-stylesheet/);
  assert.match(uiComponents, /fa-stylesheet/);
});

test("the popup does not defer its first data request", () => {
  const popupJs = readProjectFile("popup/popup.js");

  // A requestAnimationFrame -> requestIdleCallback({ timeout: 100 }) hop sat
  // between the settings read and the first getSiteData / getTimeData, holding
  // the popup on placeholder zeros and skeleton rows for a frame plus up to the
  // idle timeout. Matched as a call so that prose in a comment cannot satisfy or
  // defeat the guard.
  assert.doesNotMatch(popupJs, /requestIdleCallback\s*\(/);
  assert.match(
    popupJs,
    /showCurrentSiteInfo\(\);\s*\n\s*showSitesRanking\("today"\);/,
  );
});

test("message responses do not wait on the active tab lookup", () => {
  const backgroundJs = readProjectFile("background.js");

  // Every message handler awaits initializationPromise. While that promise also
  // covered the tab lookup, each getSiteData / getTimeData response paid an
  // extra round trip before the popup could render its first number. Matched as
  // an awaited call so the comments describing the split do not trip it.
  const start = backgroundJs.indexOf("async function initializeBackgroundScript");
  const end = backgroundJs.indexOf("async function restoreActiveTab");

  assert.ok(start !== -1 && end > start, "initialization block not found");
  assert.doesNotMatch(backgroundJs.slice(start, end), /await\s+chrome\.tabs\.query/);
  assert.match(backgroundJs, /^restoreActiveTab\(\);$/m);
});

test("site icons resolve from Chrome's own favicon cache", () => {
  const popupJs = readProjectFile("popup/popup.js");
  const manifest = JSON.parse(readProjectFile("manifest.json"));

  // icons.duckduckgo.com/ip3/<domain>.ico disclosed every tracked domain to a
  // third party. Keep all icon lookups on the extension endpoint.
  assert.doesNotMatch(popupJs, /icons\.duckduckgo\.com\/ip3\//);
  assert.match(popupJs, /chrome\.runtime\.getURL\("\/_favicon\/"\)/);
  assert.ok(
    manifest.permissions.includes("favicon"),
    "manifest must declare the favicon permission",
  );
});
