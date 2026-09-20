# Change: Optimize UI Interaction and Display

## Why

The current Chronos extension has CSS variable duplication across three files (shared.css, popup.css, options.css) with conflicting color palettes. Additionally, critical user actions like "Clear All Data" lack confirmation dialogs, and feedback is limited to static status messages. These issues reduce the polish and usability of the extension.

## What Changes

- **Unified CSS Variable System**: Consolidate color variables from shared.css, popup.css, and options.css into a single source of truth. Update popup and options to reference shared.css variables.
- **Confirmation Modal**: Add modal dialog component for destructive actions, specifically "Clear All Data" in options page.
- **Toast Notifications**: Replace inline status-message divs with animated toast notifications for user feedback.
- **Accessibility Improvements**: Add ARIA labels and keyboard navigation support.
- **Loading States**: Add spinner/progress indicators for export and import operations.
- **Popup Polish**: Ensure popup export feedback uses the shared toast/loading system and fallback icons resolve from the shared extension icon directory.
- **Verification Coverage**: Add lightweight static tests and a local UI harness for repeatable validation of the optimized interaction layer.

## Impact

- Affected specs: `ui-layer`
- Affected code:
  - `styles/shared.css` - Base CSS variables (modified)
  - `popup/popup.css` - Remove duplicate variables (modified)
  - `popup/popup.html` - Add toast container (modified)
  - `popup/popup.js` - Add export toast/loading feedback and shared icon fallback path (modified)
  - `options/options.css` - Remove duplicate variables (modified)
  - `options/options.html` - Add modal + toast (modified)
  - `utils/ui-components.js` - Add Modal, Toast components (modified)
  - `tests/ui-optimization.test.mjs` - Add automated UI optimization checks (created)
  - `tests/ui-harness.html` - Add local browser verification harness (created)
