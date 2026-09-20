## 1. CSS Variable Unification

- [x] 1.1 Update shared.css primary-color to match popup/options (#111827)
- [x] 1.2 Remove duplicate variables from popup.css
- [x] 1.3 Remove duplicate variables from options.css

## 2. Modal Component

- [x] 2.1 Add Modal to utils/ui-components.js
- [x] 2.2 Add Modal styles to shared.css
- [x] 2.3 Add modal container to options.html
- [x] 2.4 Wire up confirmation in options.js clear-data handler

## 3. Toast Notifications

- [x] 3.1 Add Toast to utils/ui-components.js
- [x] 3.2 Add Toast styles to shared.css
- [x] 3.3 Add toast container to popup.html and options.html
- [x] 3.4 Replace status-message with toast calls
- [x] 3.5 Remove the now-unused .status-message and fadeIn rules from shared.css

## 4. Loading States

- [x] 4.1 Add button loading state to shared.css
- [x] 4.2 Add loading to export/import buttons in options.js

## 5. Accessibility

- [x] 5.1 Add aria-labels to icon buttons
- [x] 5.2 Add keyboard navigation support

## 6. Verification

- [x] 6.1 Test theme toggle in popup
- [x] 6.2 Test theme persists across pages
- [x] 6.3 Test modal confirm/cancel
- [x] 6.4 Test toast notifications
- [x] 6.5 Test loading states
- [x] 6.6 Run openspec validate

## Verification Notes

- 6.1–6.5 were verified by hand in Chrome; the evidence is recorded in
  `workflow/validation-report.md`. They are not reproducible in CI because they
  need a real extension host. Re-confirmed by the project owner on 2026-09-20
  after the follow-up defect fixes.
- 6.6 needs the `openspec` CLI, which is not vendored in this repository.
- Repeatable coverage lives in `tests/`:
  - `tests/utils.test.mjs` — runtime unit tests for the shared helpers
  - `tests/ui-optimization.test.mjs` — static assertions over source and styles
  - `tests/ui-harness.html` — manual harness for modal, toast, and loading states

Run `node --test tests/` to execute the automated suites.
