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

test("both pages export a live snapshot through the shared Blob download", () => {
  for (const path of ["popup/popup.js", "options/options.js"]) {
    assert.match(readProjectFile(path), /await downloadUsageData\(\)/);
  }
  const download = readProjectFile("utils/usage-data.js");
  assert.match(download, /action: "getTimeData"/);
  assert.match(download, /URL\.createObjectURL\(/);
});
