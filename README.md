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

## How It Works
Chronos uses Chrome's extension API to monitor active tabs and track the time spent on each domain. The extension:

- Records when you activate or switch tabs
- Tracks when you navigate to different URLs within the same tab
- Monitors browser focus and system idle state to pause tracking when you are not actively using Chrome
- Aggregates time per domain per day, keyed by your **local** calendar date
- Persists data through a Manifest V3 alarm that fires once a minute, so nothing is lost when the background service worker is suspended
- Refreshes the popup every 5 seconds while it is open

## Data Retention
Daily history older than **90 days** is pruned automatically the next time data is written to storage. All-time totals per domain are kept indefinitely. Export your data before upgrading if you need to keep older per-day history.

## Storage Limits
Chrome caps `storage.local` at roughly 5 MB unless the `unlimitedStorage` permission is requested, which Chronos deliberately avoids. The footprint stays small because daily history is pruned to 90 days and writes only happen when data actually changed. If a write is still rejected because storage is full, the retention window is halved automatically (down to a 7 day floor) and the write is retried — the extension gives up history depth rather than silently stopping.

## Technical Implementation
- **Background Service Worker**: Runs in the background to track tab activity and record time data
- **Chrome Storage API**: Stores browsing data locally in your browser
- **Idle Detection API**: Uses `chrome.idle` to pause tracking on idle or screen lock
- **Alarms API**: Uses `chrome.alarms` for persistence that survives service worker suspension
- **Shared Modules**: `utils/utils.js` (domain, time formatting, theme, local dates), `utils/usage-stats.js` (period aggregation behind the ranking), and `utils/ui-components.js` (modal, toast, loading, empty and error states)
- **Design Tokens**: `styles/shared.css` is the single source of truth for colors, spacing, and theming
- **Favicon Caching**: each site icon is resolved at most once per popup session, so the icon service is not queried again on every refresh
- **Tab Events API**: Monitors tab switching, updating, and activation
- **Window Focus Events**: Detects when the browser gains or loses focus
- **Data Visualization**: Presents statistics in an easy-to-understand format

## Privacy
Usage data and settings are stored only in your browser's local extension storage. Chronos has no backend and never uploads your usage statistics.

Two caveats are worth knowing, because they do involve third-party requests:

- **Site icons** are fetched from DuckDuckGo's icon service (`icons.duckduckgo.com/ip3/<domain>.ico`) whenever the popup renders a site row. That request reveals which domains you have tracked to DuckDuckGo. Each domain is only requested once per popup session (the result is cached), so opening the popup repeatedly does not keep re-reporting the same sites. Remove the `getFaviconUrl` call in `popup/popup.js` to fall back to the bundled extension icon instead.
- **Font Awesome and Google Fonts (Sora)** are loaded from CDNs, which exposes your IP address and request timing to those providers.

Neither request carries your time statistics.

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

- `tests/utils.test.mjs` — runtime unit tests for the shared helpers (local date keys, week/month boundaries, time formatting, domain extraction)
- `tests/usage-stats.test.mjs` — runtime unit tests for the period aggregation behind the site ranking
- `tests/ui-optimization.test.mjs` — static assertions over the source (design tokens, stylesheet order, loading states, accessibility wiring, plus regression guards for the local-date, time-format and error-state fixes)
- `tests/ui-harness.html` — open in a browser to exercise modal, toast, and loading states by hand

## License
This project is open source and available for personal and educational use.

## Contributing
Contributions are welcome! Feel free to submit issues or pull requests to help improve Chronos.