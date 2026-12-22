/**
 * storage.js — All localStorage access lives here.
 * All public functions are async.
 */

const STORAGE_KEY = "terea-tracker";

const DEFAULT_DATA = {
  version: 1,
  settings: { packPriceCents: 500, packSize: 20 },
  days: {},
  journal: {},
  triggers: [],
  meta: { lastExportTimestamp: null },
};

// ── Validation ────────────────────────────────────────────────────────────────

/** Returns true if `key` matches the "YYYY-MM-DD" date format. */
function isValidDayKey(key) {
  return /^\d{4}-\d{2}-\d{2}$/.test(key);
}

/**
 * Returns true if `entry` is a well-formed day object with a valid count,
 * packPriceCents, and packSize.
 * @param {*} entry
 * @returns {boolean}
 */
function isValidDayEntry(entry) {
  return (
    entry !== null &&
    typeof entry === "object" &&
    typeof entry.count === "number" &&
    Number.isInteger(entry.count) &&
    entry.count >= 0 &&
    entry.count <= 200 &&
    typeof entry.packPriceCents === "number" &&
    typeof entry.packSize === "number"
  );
}

/**
 * Validates the top-level structure of a data object loaded from storage.
 * Returns false if the version, settings, or any day entry is malformed.
 * @param {*} data
 * @returns {boolean}
 */
function validateData(data) {
  if (data === null || typeof data !== "object") return false;
  if (data.version !== 1) return false;
  if (!data.settings || typeof data.settings !== "object") return false;
  if (
    typeof data.settings.packPriceCents !== "number" ||
    typeof data.settings.packSize !== "number"
  )
    return false;
  if (!data.days || typeof data.days !== "object") return false;
  for (const [key, entry] of Object.entries(data.days)) {
    if (!isValidDayKey(key)) return false;
    if (!isValidDayEntry(entry)) return false;
  }
  return true;
}

// ── Core read / write ─────────────────────────────────────────────────────────

/**
 * Loads and validates the full data object from localStorage.
 * Returns a fresh copy of DEFAULT_DATA if nothing is stored yet.
 * Throws if the stored JSON is unparseable or fails validation.
 * @returns {Promise<object>}
 */
export async function loadData() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) {
    return structuredClone(DEFAULT_DATA);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Saved data is damaged (JSON parse error). Will not overwrite.");
  }
  if (!validateData(parsed)) {
    throw new Error("Saved data has an unexpected structure. Will not overwrite.");
  }
  // Ensure optional fields exist (backward compat)
  if (!parsed.meta) parsed.meta = { lastExportTimestamp: null };
  if (!parsed.journal || typeof parsed.journal !== "object" || Array.isArray(parsed.journal)) parsed.journal = {};
  if (!Array.isArray(parsed.triggers)) parsed.triggers = [];
  if (!parsed.settings.theme) parsed.settings.theme = "pink";
  if (!parsed.settings.language) parsed.settings.language = "en";
  return parsed;
}

/**
 * Serialises `data` to JSON and writes it to localStorage.
 * Throws if the write fails (e.g. storage quota exceeded).
 * @param {object} data
 * @returns {Promise<void>}
 */
async function writeData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    throw new Error("Failed to save data: " + err.message);
  }
}

// ── Settings ──────────────────────────────────────────────────────────────────

/**
 * Returns the current pack settings (packPriceCents, packSize).
 * @returns {Promise<{packPriceCents: number, packSize: number}>}
 */
export async function getSettings() {
  const data = await loadData();
  return data.settings;
}

/**
 * Persists pack settings, rounding both values to whole numbers.
 * @param {{packPriceCents: number, packSize: number}} settings
 * @returns {Promise<void>}
 */
export async function saveSettings(settings) {
  const data = await loadData();
  data.settings = {
    packPriceCents: Math.round(settings.packPriceCents),
    packSize: Math.round(settings.packSize),
  };
  await writeData(data);
}

// ── Day operations ────────────────────────────────────────────────────────────

/**
 * Saves or updates the terea count for a given day.
 * Preserves the original price/packSize when editing an existing entry.
 * On the very first save ever, requests persistent storage from the browser.
 * @param {string} dateStr - "YYYY-MM-DD"
 * @param {number} count - Whole number 0–200
 * @returns {Promise<void>}
 */
export async function saveDay(dateStr, count) {
  if (!isValidDayKey(dateStr)) throw new Error("Invalid date key: " + dateStr);
  if (!Number.isInteger(count) || count < 0 || count > 200)
    throw new Error("Count must be a whole number 0–200.");

  const data = await loadData();
  const isFirst = Object.keys(data.days).length === 0;
  const existing = data.days[dateStr];

  data.days[dateStr] = {
    count,
    // Keep original price when editing an existing day; use current settings for new days
    packPriceCents: existing ? existing.packPriceCents : data.settings.packPriceCents,
    packSize: existing ? existing.packSize : data.settings.packSize,
  };

  await writeData(data);

  if (isFirst) {
    try {
      if (navigator.storage && navigator.storage.persist) {
        await navigator.storage.persist();
      }
    } catch {
      // Non-critical — ignore
    }
  }
}

/**
 * Removes the day entry for `dateStr`. Does nothing if the entry doesn't exist.
 * @param {string} dateStr - "YYYY-MM-DD"
 * @returns {Promise<void>}
 */
export async function deleteDay(dateStr) {
  if (!isValidDayKey(dateStr)) throw new Error("Invalid date key: " + dateStr);
  const data = await loadData();
  if (!data.days[dateStr]) return; // already gone
  delete data.days[dateStr];
  await writeData(data);
}

// ── Export / Import ───────────────────────────────────────────────────────────

/**
 * Exports all data as a formatted JSON file and triggers a browser download.
 * Also updates the lastExportTimestamp in storage.
 * @returns {Promise<void>}
 */
export async function exportToJSON() {
  const data = await loadData();
  data.meta.lastExportTimestamp = Date.now();
  await writeData(data);

  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const dateStr = new Date().toISOString().slice(0, 10);
  a.download = `terea-tracker-backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * importFromJSON(file) — Validates, shows conflicts, merges.
 * Returns { merged: number, skipped: number, added: number }
 * Throws on validation errors.
 * conflictResolver(dateStr, existing, incoming) must return 'keep' | 'replace'
 */
export async function importFromJSON(file, conflictResolver) {
  const text = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("File is not valid JSON.");
  }
  if (!validateData(parsed)) {
    throw new Error("File data has an unexpected structure or is damaged.");
  }

  const current = await loadData();
  let added = 0;
  let merged = 0;
  let skipped = 0;

  for (const [dateStr, entry] of Object.entries(parsed.days)) {
    if (current.days[dateStr]) {
      const decision = await conflictResolver(dateStr, current.days[dateStr], entry);
      if (decision === "replace") {
        current.days[dateStr] = entry;
        merged++;
      } else {
        skipped++;
      }
    } else {
      current.days[dateStr] = entry;
      added++;
    }
  }

  await writeData(current);
  return { added, merged, skipped };
}

// ── Last export reminder helper ───────────────────────────────────────────────

/**
 * Returns the Unix timestamp (ms) of the last export, or null if never exported.
 * @returns {Promise<number|null>}
 */
export async function getLastExportTimestamp() {
  const data = await loadData();
  return data.meta?.lastExportTimestamp ?? null;
}

// ── Demo data ─────────────────────────────────────────────────────────────────

/**
 * Seed ~90 days of realistic demo data (skipping ~15% of days to show missing).
 * Only writes if there are currently no saved days.
 */
export async function seedDemoData() {
  const data = await loadData();
  if (Object.keys(data.days).length > 0) return; // don't overwrite real data

  const today = new Date();
  const baseCount = 14; // average daily count

  for (let i = 89; i >= 0; i--) {
    // Skip ~15% of days to simulate missing entries
    if (Math.random() < 0.15) continue;

    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

    // Vary count with a simple pattern: slightly lower on weekends, with noise
    const isWeekend = d.getDay() === 0 || d.getDay() === 6;
    const noise = Math.floor(Math.random() * 9) - 4; // -4 to +4
    const count = Math.max(0, Math.min(200, baseCount + noise + (isWeekend ? -3 : 0)));

    // Simulate a small price change ~60 days ago
    const packPriceCents = i > 60 ? 450 : 500;

    data.days[key] = { count, packPriceCents, packSize: 20 };
  }

  await writeData(data);
}

// ── Theme ─────────────────────────────────────────────────────────────────────

/**
 * Persists the chosen colour theme ("pink" | "green") into settings.
 * @param {string} theme
 * @returns {Promise<void>}
 */
export async function saveTheme(theme) {
  const data = await loadData();
  data.settings.theme = theme;
  await writeData(data);
}

/**
 * Persists the chosen language ("en" | "es") into settings.
 * @param {string} lang
 * @returns {Promise<void>}
 */
export async function saveLanguage(lang) {
  const data = await loadData();
  data.settings.language = lang;
  await writeData(data);
}

// ── Journal ───────────────────────────────────────────────────────────────────

/**
 * Saves a journal entry for `dateStr`. If `text` is blank, the entry is deleted.
 * @param {string} dateStr - "YYYY-MM-DD"
 * @param {string} text
 * @returns {Promise<void>}
 */
export async function saveJournalEntry(dateStr, text) {
  if (!isValidDayKey(dateStr)) throw new Error("Invalid date key: " + dateStr);
  const data = await loadData();
  if (text.trim() === "") {
    delete data.journal[dateStr];
  } else {
    data.journal[dateStr] = text;
  }
  await writeData(data);
}

/**
 * Unconditionally removes the journal entry for `dateStr`.
 * @param {string} dateStr - "YYYY-MM-DD"
 * @returns {Promise<void>}
 */
export async function deleteJournalEntry(dateStr) {
  const data = await loadData();
  delete data.journal[dateStr];
  await writeData(data);
}

// ── Triggers ──────────────────────────────────────────────────────────────────

/**
 * Appends a new trigger string to the triggers list.
 * Throws if `text` is empty after trimming.
 * @param {string} text
 * @returns {Promise<void>}
 */
export async function addTrigger(text) {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Trigger cannot be empty.");
  const data = await loadData();
  data.triggers.push(trimmed);
  await writeData(data);
}

/**
 * Removes the trigger at the given array index.
 * @param {number} index
 * @returns {Promise<void>}
 */
export async function deleteTrigger(index) {
  const data = await loadData();
  data.triggers.splice(index, 1);
  await writeData(data);
}

// ── Multi-window sync ─────────────────────────────────────────────────────────

/**
 * Call once; fires callback whenever another window saves to the same key.
 */
export function listenForStorageChanges(callback) {
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      callback();
    }
  });
}
