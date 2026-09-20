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

test("popup derives week and month boundaries from local dates", () => {
  const popupJs = readProjectFile("popup/popup.js");

  assert.doesNotMatch(popupJs, /toISOString/);
  assert.match(
    popupJs,
    /import\s+\{[\s\S]*?getStartOfWeek[\s\S]*?\}\s+from\s+"\.\.\/utils\/utils\.js"/,
  );
  assert.match(popupJs, /getStartOfMonth\(/);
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
