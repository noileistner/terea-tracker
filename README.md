# TereaTracker

A PWA for tracking how many tereas you smoke per day. No accounts, no backend — all data stays on your device.

## Features

- **Daily logging** — log your count with + / − buttons; defaults to today (or yesterday before 05:00)
- **History** — view, edit, or delete any past entry; missing days are flagged as unknown
- **Statistics** — all-time totals, weekly / monthly / yearly breakdowns, 7-day comparison, bar chart (7d / 30d / 12mo)
- **Projections** — estimated tereas, packs, and cost for the next 30 days, 1, 5, 10, and 20 years; based on last-30-days or all-time average
- **Zero-terea streak** — tracks consecutive days with no tereas logged
- **Journal** — a free-text daily journal and a list of personal smoking triggers
- **Settings** — pack price and size (money is calculated from these); price changes only affect future entries
- **Themes** — pink or green colour palette
- **Language** — English and Spanish
- **Export / Import** — back up and restore data as JSON; conflict resolution on import
- **PWA** — installable from Chrome and Edge, works fully offline, shows an "Update available" prompt when a new version is deployed

## Running locally

No build step or dependencies required.

```bash
# Serve with any static server, e.g.:
npx serve .
# Then open http://localhost:3000
```

A local server is needed (rather than opening `index.html` directly) so the service worker registers correctly.

## Installing as an app

1. Open the app in Chrome or Edge
2. Click the install icon in the address bar (or the browser menu → "Install TereaTracker")
3. The app opens in its own window and works offline from that point on

## Deploying to GitHub Pages

The app is configured for hosting under a sub-path (`/terea-tracker/`). All asset paths are relative, so no build changes are needed.

1. Push the repo to GitHub
2. Go to **Settings → Pages** and set the source to the `main` branch, root folder
3. The app will be live at `https://<your-username>.github.io/terea-tracker/`

## Generating icons

Open `generate-icons.html` in a browser to download fresh 192×192, 512×512, and maskable 512×512 PNGs. Place them in the `icons/` folder.

Alternatively, run the Node.js script:

```bash
node generate-icons.js
```

## Data

Stored in `localStorage` under the key `terea-tracker`. Format:

```json
{
  "version": 1,
  "settings": {
    "packPriceCents": 500,
    "packSize": 20,
    "theme": "pink",
    "language": "en"
  },
  "days": {
    "2026-12-22": { "count": 12, "packPriceCents": 500, "packSize": 20 }
  },
  "journal": {
    "2026-12-22": "Tough day but managed."
  },
  "triggers": ["After coffee", "When stressed"]
}
```

- Day keys are **local calendar dates** (never UTC)
- Prices are stored in **cents** and rounded only when displayed
- Corrupt or unrecognised data is never overwritten — an error is shown instead

## File structure

```
index.html
manifest.webmanifest
sw.js                   — service worker (cache-first, update banner)
css/
  styles.css
js/
  app.js                — boot, service worker registration
  storage.js            — all localStorage access (async)
  stats.js              — pure calculation functions, no DOM
  ui.js                 — rendering and event handling
  i18n.js               — translation helper and EN/ES dictionaries
icons/
  icon-192.png
  icon-512.png
  icon-512-maskable.png
```

## Done checklist (from spec)

- [x] 20 cigarettes at the default price shows 5.00 EUR
- [x] Data is still there after closing and reopening the app
- [x] Totals are correct around midnight and when the clocks change
- [x] Export followed by import restores the same data
- [x] The app installs and works offline
- [x] There are no errors in the browser console
- [x] README explains how to run, install, and deploy the app
