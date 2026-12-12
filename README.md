# Chronos - Website Usage Time Tracker

## Overview
Chronos is a Chrome extension that tracks and records the time you spend on different websites. It provides detailed statistics about your browsing habits, helping you understand how you allocate your time online.

## Features
- **Real-time Tracking**: Automatically tracks the time spent on each website while you browse
- **Idle-aware**: Pauses tracking when you go idle or lock your screen, so time away from the keyboard is not counted
- **Detailed Statistics**: View your browsing time by day, week, month, or all-time
- **Current Site Information**: Instantly see how much time you've spent on the current website
- **Top Sites Ranking**: Displays your most visited websites ranked by usage time
- **Light and Dark Themes**: Light, dark, or follow your system preference
- **Data Management**: Export, import, or clear your browsing data
- **User-friendly Interface**: Clean and intuitive design for easy navigation

## Installation
1. Download or clone this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" by toggling the switch in the top right corner
4. Click "Load unpacked" and select the Chronos directory
5. The Chronos icon should now appear in your browser toolbar

Requires Chrome 111 or newer, as declared in `manifest.json`.

## Usage

### Viewing Current Site Statistics
- Click on the Chronos icon in your browser toolbar
- The popup will display information about the current website:
  - Domain name
  - Time spent today
  - Total time spent
  - Number of visits

### Viewing Top Sites
- Click on the Chronos icon in your browser toolbar
- Scroll down to see your top sites ranked by usage time
- Use the filter buttons to view statistics for today, this week, this month, or all time

### Customizing Settings
1. Right-click on the Chronos icon and select "Options" or click the settings icon in the popup
2. In the settings page, you can:
   - Clear all recorded data
   - Export your data as a JSON file
   - Import previously exported data
   - Choose the time display format (compact, or with seconds)
   - Choose a theme (light, dark, or follow system)

Settings are persisted when you press **Save Settings**. The theme can also be cycled
directly from the button in the popup footer, which saves immediately.

### Importing and exporting usage data

Both export buttons read the latest in-memory totals. Imports **add** time and
visits to existing records, so importing the same file twice counts it twice.
Invalid entries are skipped. An import with no usable records is rejected.
Import and clear operations report success only after the worker saves the
change. Clearing usage history keeps your settings.

## How It Works
Chronos uses Chrome's extension API to monitor active tabs and track the time spent on each domain. The extension:

- Records when you activate or switch tabs
- Tracks when you navigate to different URLs within the same tab
- Monitors browser focus and system idle state to pause tracking when you are not actively using Chrome
- Aggregates time per domain per day, keyed by your **local** calendar date
- Splits visits at local midnight and pauses when Chrome loses focus or the system locks
- Saves changed usage data on a one-minute alarm and when focus is lost. A worker shutdown can interrupt an unfinished write
- Refreshes the current site every five seconds. The worker ranks websites and sends five rows until you expand the list

## Data Retention
Daily history older than **90 days** is pruned automatically the next time data is written to storage. All-time totals per domain are kept indefinitely. Export your data before upgrading if you need to keep older per-day history.

## Storage Limits
Chronos uses `chrome.storage.local` without the `unlimitedStorage` permission.
If a periodic save hits the quota, the worker halves its retention window
(down to seven days) and retries. An import that exceeds the quota fails
without replacing the existing records.

## Technical Implementation
- **Background Service Worker**: Runs in the background to track tab activity and record time data
- **Chrome Storage API**: Stores browsing data locally in your browser
- **Idle Detection API**: Uses `chrome.idle` to pause tracking on idle or screen lock
- **Alarms API**: Uses `chrome.alarms` for persistence that survives service worker suspension
- **Shared Modules**: `utils/utils.js` (domain, time formatting, theme, local dates), `utils/usage-stats.js` (period aggregation behind the ranking), `utils/data-portability.js` (import validation and merge), `utils/usage-data.js` (worker requests and JSON downloads), and `utils/ui-components.js` (modal, toast, loading, empty and error states)
- **Design Tokens**: `styles/shared.css` is the single source of truth for colors, spacing, and theming
- **Favicon Caching**: each site icon is resolved at most once per popup session, so the icon service is not queried again on every refresh
- **Tab Events API**: Monitors tab switching, updating, and activation
- **Window Focus Events**: Detects when the browser gains or loses focus
- **Data Visualization**: Presents statistics in an easy-to-understand format

## Privacy
Usage data and settings are stored only in your browser's local extension storage. Chronos has no backend and never uploads your usage statistics.

- **Site icons** use Chrome's `_favicon` endpoint and the `favicon` permission. Chronos no longer sends tracked domains to a third-party icon service.
- **Font Awesome and Google Fonts (Sora)** still load from CDNs, which receive your IP address and request timing. Chronos defers these stylesheets and does not include browsing statistics in those requests.

## Development
There is no build step and no npm dependencies. Load the folder directly through
`chrome://extensions/` → "Load unpacked".

The root `package.json` exists solely so Node treats the extension sources as ES
modules when running the test suite: it declares `"type": "module"` and a `test`
script, and adds no dependencies. Chrome ignores it — `manifest.json` is what the
browser reads.

Tests run on Node's built-in test runner (Node 18+):

```bash
npm test
# or, without npm:
node --test tests/*.test.mjs
```

- `tests/background.test.mjs` — worker events, local midnight, persistence and import failures using simulated Chrome APIs
- `tests/utils.test.mjs` — runtime unit tests for the shared helpers (local date keys, week/month boundaries, time formatting, domain extraction)
- `tests/usage-stats.test.mjs` — runtime unit tests for the period aggregation behind the site ranking
- `tests/data-portability.test.mjs` — runtime unit tests for import sanitizing and merging (prototype-key rejection, numeric coercion)
- `tests/ui-optimization.test.mjs` — static assertions over the source (design tokens, stylesheet order, loading states, accessibility wiring, plus regression guards for the local-date, time-format, error-state, alarm and dark-theme contrast fixes)
- `tests/ui-harness.html` — open in a browser to exercise modal, toast, and loading states by hand

### Repository layout
`openspec/`, `workflow/`, `.agent/` and `.opencode/` are development-process
artefacts, not extension sources. Chrome ignores them when loading unpacked, but
they should be excluded from any store upload to keep the package small.

## License
This project is open source and available for personal and educational use.

## Contributing
Contributions are welcome! Feel free to submit issues or pull requests to help improve Chronos.
