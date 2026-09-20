## 1. CSS Variable Unification

- [x] 1.1 Update shared.css primary-color from #4a6cf7 to #111827 to match current popup/options
- [x] 1.2 Remove duplicate variable definitions from popup.css, keep only page-specific styles
- [x] 1.3 Remove duplicate variable definitions from options.css, keep only page-specific styles
- [x] 1.4 Verify theme application works consistently across both pages

## 2. Modal Component

- [x] 2.1 Add Modal component to utils/ui-components.js
- [x] 2.2 Add Modal styles to shared.css
- [x] 2.3 Update options.html to include modal container
- [x] 2.4 Add confirmation logic to clear-data-btn handler in options.js

## 3. Toast Notifications

- [x] 3.1 Add Toast component to utils/ui-components.js
- [x] 3.2 Add Toast styles to shared.css
- [x] 3.3 Update popup.html and options.html to include toast container
- [x] 3.4 Replace inline status-message with toast calls in options.js
- [x] 3.5 Add toast calls to popup.js for export feedback

## 4. Loading States

- [x] 4.1 Add button loading state (spinner + disabled) to shared.css
- [x] 4.2 Update export-data-btn to show loading state during export
- [x] 4.3 Update import-data-btn to show loading state during import

## 5. Accessibility

- [x] 5.1 Add aria-labels to all icon buttons in popup.html
- [x] 5.2 Add aria-labels to all icon buttons in options.html
- [x] 5.3 Add keyboard navigation (Enter/Space) support for buttons

## 6. Validation

- [x] 6.1 Test theme toggle in popup works correctly
- [x] 6.2 Test theme selection in options persists to popup
- [x] 6.3 Test clear data modal appears and cancels correctly
- [x] 6.4 Test clear data modal confirms and clears data
- [x] 6.5 Test toast notifications appear and auto-dismiss
- [x] 6.6 Test export shows loading indicator
- [x] 6.7 Test import shows loading indicator
- [x] 6.8 Run openspec validate
