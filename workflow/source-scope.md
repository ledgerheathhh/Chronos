# Source Scope

## Analyzed Files

### UI Layer
- `popup/popup.html` - Main popup interface (360px width)
- `popup/popup.css` - Popup styles with custom CSS variables
- `options/options.html` - Settings page
- `options/options.css` - Options styles
- `styles/shared.css` - Shared base styles

### Logic
- `utils/utils.js` - Utilities (extractDomain, formatTime, applyTheme)
- `utils/ui-components.js` - UI components (LoadingState, ErrorState, EmptyState)

### Background
- `background.js` - Service worker for tracking

## Scope Boundary

**In Scope:**
- CSS variable system and theme implementation
- UI component library (shared.css)
- Interaction patterns (popup, options)

**Out of Scope:**
- Background service worker logic
- Data storage layer (chrome.storage)
- Tracking reliability (separate change)

## Key Findings

1. **Three CSS variable systems** - shared.css, popup.css, options.css use different palettes
2. **applyTheme() centralized** - Theme logic is in utils.js but each page redefines variables
3. **Missing confirmation dialog** - Clear data action has no modal
4. **Underutilized components** - EmptyState/ErrorState defined but not used