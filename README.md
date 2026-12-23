# TereaTracker

Track how many Tereas (heated tobacco sticks) you smoke each day and what
they cost you. Works offline, needs no account, and keeps all data on your device.

**[Open the app](https://noileistner.github.io/terea-tracker/)**

![TereaTracker main screen part 1](docs/TereaTracker-ss1.png)
![TereaTracker main screen part 2](docs/TereaTracker-ss2.png)

## Features

- **Daily log**: enter one number per day, and edit or fill in past days
- **Statistics**: totals, money spent, comparisons and charts by week, month and year
- **Projections**: estimated tereas, packs and cost for the next 30 days and up to 20 years
- **Zero-terea streak**: consecutive days logged as 0
- **Journal**: daily notes and a list of your smoking triggers
- **Backup**: export and import your data as JSON
- **Customisable**: pack price and size, two colour themes, English and Spanish

## Installing as an app

1. Open the app in a browser: https://noileistner.github.io/terea-tracker/
2. Click the install icon in the address bar
3. The app opens in its own window and works offline from that point on

## Running locally

No build step or dependencies. The app has to be served over HTTP, because opening `index.html` directly from disk breaks the ES modules and the service worker. Any static file server works. Python 3 is preinstalled on macOS:

```bash
git clone https://github.com/noileistner/terea-tracker.git
cd terea-tracker
python3 -m http.server 3000
```

If you have [Node.js](https://nodejs.org), `npx serve .` works too.

Then open http://localhost:3000.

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

## Built with

Plain HTML, CSS and JavaScript, with no frameworks or dependencies.
