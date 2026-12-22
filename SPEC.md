# TereaTracker

A web app that tracks how many tereas I smoke per day.
It must be installable as an app (PWA) on Windows and phones, and work offline.

## Tech rules

- Use Node.js
- No backend, accounts or analytics: data stays on the device
- Use relative paths everywhere. The app is hosted on GitHub Pages
  under /terea-tracker/

## Features (version 1)

### Daily entry

1. The main screen asks "How many today?", with a number field, - and +
   buttons and a Save button
2. One total per day. Saving a day again replaces its number, and the
   screen shows the number already saved
3. A date picker to fill in or correct past days. No future dates
4. The date defaults to today, or to yesterday before 05:00
5. Only whole numbers from 0 to 200. 0 is a valid day
6. A history list where days can be edited or deleted
7. Show which days since the first entry are missing. A missing day is
   unknown and must never be counted as 0

### Analytics

8. Total smoked and total money spent
9. Totals and money for this week (from Monday), this month and this year
10. Average per logged day, and highest and lowest day
11. Last 7 days compared with the 7 days before, using daily averages
12. A bar chart for 7 days, 30 days or 12 months. Missing days must look
    different from days with 0

### Future statistics

13. "If things keep going like this": cigarettes, packs and money for the
    next 30 days, 1 year and 5 years
14. Projection = average per logged day over the last 30 calendar days x
    number of days
15. Show projections only when those 30 days include at least 7 logged days.
    Before that, show how many more are needed
16. Label projections as estimates, and show the average they are based on

### Settings and backup

17. Pack price (default 5.00 EUR) and cigarettes per pack (default 20)
18. Money = cigarettes x pack price / cigarettes per pack.
    With the defaults, each one costs 0.25 EUR
19. A new price applies only to days first saved after the change.
    Editing an old day's number keeps its original price
20. Export all data to a JSON file
21. Import from a JSON file: validate it and ask before changing anything.
    If a day exists in both, ask which version to keep

## Data

- Store in localStorage under the key "terea-tracker"
- Format:
  {
    "version": 1,
    "settings": { "packPriceCents": 500, "packSize": 20 },
    "days": {
      "2026-12-22": { "count": 12, "packPriceCents": 500, "packSize": 20 }
    }
  }
- Day keys are local calendar dates (YYYY-MM-DD), never made from UTC
- Store prices in cents. Round only when showing them
- Calculate all statistics from the days. Do not store them separately
- If the saved data is damaged, show an error and do not overwrite it
- Call navigator.storage.persist() after the first day is saved
- Only storage.js may access localStorage. Its functions are async
- Re-read the saved data before each change, and listen for the "storage"
  event so that several open windows stay in sync
- If saving fails, show an error. Never show a day as saved if it is not
- Show a small, dismissible reminder if the last export was over 30 days ago

## File structure

- index.html
- manifest.webmanifest
- sw.js
- css/styles.css
- js/storage.js: load, save, import and export
- js/stats.js: totals and day grouping, with no DOM code
- js/ui.js: rendering and events
- js/app.js: startup and service worker registration
- icons/: 192x192, 512x512 and a maskable 512x512 PNG

## Design

- Clean and simple, usable with one hand on a phone
- Also looks good in a desktop window
- Light and dark mode, following the system setting
- Neutral tone: no judging messages
- Accessible: keyboard support, labels and good contrast

## PWA

- Installable from Edge and Chrome, opening in its own window
- Works fully offline after the first visit
- When I publish an update, show an "Update available" button that reloads
  the app. Users must never get stuck on an old version
- Updating must never delete saved data

## How to work

1. Read this whole file, then show me a plan before writing code
2. Ask me if anything is unclear
3. Build and test the tracker first, then add the PWA parts
4. Explain the main decisions briefly
5. Do not add features that are not listed here
6. Do not commit or push unless I ask

## Done when

- [ ] 20 cigarettes at the default price shows 5.00 EUR
- [ ] Data is still there after closing and reopening the app
- [ ] Totals are correct around midnight and when the clocks change
- [ ] Export followed by import restores the same data
- [ ] The app installs and works offline
- [ ] There are no errors in the browser console
- [ ] README.md explains how to run, install and deploy the app

## Later (do not build yet)

- Daily limit