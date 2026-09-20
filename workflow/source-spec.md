# Source Specification - Chronos UI Layer

## Project Overview
- **Project**: Chronos - Chrome Extension Website Usage Time Tracker
- **Source Platform**: Chrome Extension (popup + options page)
- **Analysis Date**: 2026-04-01

## Architecture Overview

### Entry Points
1. **Popup** (`popup/popup.html`, `popup/popup.css`, `popup/popup.js`)
   - Width: 360px fixed
   - Shows current site stats + top sites ranking
   - Theme toggle, export button, settings navigation

2. **Options Page** (`options/options.html`, `options/options.css`, `options/options.js`)
   - Width: 720px max, responsive down to mobile
   - Data management (clear/export/import)
   - Display settings (time format, theme)

### Shared Resources
- **Utils** (`utils/utils.js`): `extractDomain()`, `formatTime()`, `getTodayString()`, `applyTheme()`
- **UI Components** (`utils/ui-components.js`): `LoadingState`, `ErrorState`, `EmptyState`, `debounce()`, `throttle()`
- **Shared Styles** (`styles/shared.css`): CSS variables, base styles, skeleton, buttons

---

## Current State Analysis

### CSS Variable System

**shared.css (base palette)**
```css
--primary-color: #4a6cf7;  /* Blue accent */
--text-color: #2d3748;
--bg-color: #ffffff;
```

**popup.css & options.css (current palette)**
```css
--primary-color: #111827;  /* Near-black */
--text-main: #0b0f16;
--bg-main: #ffffff;
```

**Problem**: Three different color systems exist. popup/options use near-black (#111827) while shared.css uses blue (#4a6cf7).

### Theme Implementation

| Feature | popup | options | shared.css |
|---------|-------|---------|------------|
| Light theme | default | default | default |
| Dark theme | .dark-theme | .dark-theme | .dark-theme |
| System theme | .theme-system | .theme-system | .theme-system |
| applyTheme() | via utils.js | via utils.js | N/A |

**Finding**: Theme logic is centralized in `utils.js:applyTheme()`, but each page redefines CSS variables separately.

---

## UI Components Inventory

### Existing Components

| Component | Location | Status |
|-----------|----------|--------|
| Skeleton Loading | shared.css | Implemented |
| Status Message (success/error/warning) | shared.css | Implemented |
| Empty State | shared.css | Class defined, not used in UI |
| Error State | shared.css | Class defined, not used in UI |
| Buttons (.btn, .btn-primary, .btn-danger) | shared.css | Implemented |
| Form Elements (.select-input) | shared.css | Implemented |

### Missing Components

| Component | Needed For |
|-----------|------------|
| Toast/Notification | User feedback on actions |
| Modal Dialog | Confirm destructive actions (clear data) |
| Progress Indicator | Export/import operations |
| Tooltip | Button explanations |
| Keyboard Nav | Accessibility |

---

## Interaction Analysis

### Popup Interactions
1. **Filter Tabs** (Today/Week/Month/All) - click to switch time range
2. **Theme Toggle** - click to cycle or toggle
3. **Options Button** - opens options page
4. **Export Button** - triggers data export
5. **Expand Button** - shows more top sites

### Options Interactions
1. **Clear Data** - immediate delete (no confirmation) ⚠️
2. **Export** - triggers JSON download
3. **Import** - file picker + import
4. **Save Settings** - persists to chrome.storage
5. **Theme Select** - dropdown selection
6. **Time Format Select** - dropdown selection

**Critical Issue**: Clear Data button has no confirmation dialog.

---

## Identified Optimization Opportunities

### High Priority
1. **CSS Variable Unification**: Consolidate 3 color systems into one
2. **Confirmation Dialog**: Add modal for "Clear All Data" action
3. **Shared CSS Import**: popup and options should use shared.css base

### Medium Priority
4. **Toast Notifications**: Replace status-message div with toast popup
5. **Loading States**: Add spinner for export/import operations
6. **Accessibility**: Add aria-labels, keyboard navigation

### Low Priority
7. **Micro-interactions**: Button hover effects, transitions
8. **Empty States**: Use EmptyState component for no-data scenarios
9. **Error Recovery**: Use ErrorState component for failed operations

---

## Evidence

### File References
- `popup/popup.html:99` - Inline CSS with duplicate variables
- `popup/popup.css:1-44` - CSS variable definitions
- `options/options.css:1-56` - CSS variable definitions (different values)
- `styles/shared.css:5-32` - Base CSS variables (different palette)
- `utils/utils.js:64-75` - `applyTheme()` function
- `options/options.js` - Clear data handler without confirmation

### Code Inconsistency Example
```css
/* shared.css */
--primary-color: #4a6cf7;  /* Blue */

/* popup.css */
--primary-color: #111827;  /* Near-black */
```

These should be unified.