/**
 * ui.js — All UI rendering and event handling.
 */

import {
  loadData,
  saveDay,
  deleteDay,
  saveSettings,
  exportToJSON,
  importFromJSON,
  getLastExportTimestamp,
  listenForStorageChanges,
  seedDemoData,
  saveJournalEntry,
  deleteJournalEntry,
  addTrigger,
  deleteTrigger,
  saveTheme,
} from "./storage.js";

import {
  getLocalDateStr,
  getDefaultDate,
  parseDateStr,
  todayStr,
  getMissingDays,
  getPeriodStats,
  getAllTimeStats,
  getComparison,
  getChartData,
  getProjection,
  getZeroStreak,
} from "./stats.js";

// ── State ─────────────────────────────────────────────────────────────────────

let appData = null;
let activeTab = "home";
let chartRange = "7d";
let projectionMode = "30d"; // "30d" | "alltime"
let onUpdateAvailable = null; // set by app.js

/**
 * Registers the callback that is invoked when the user clicks "Reload"
 * in the update banner. Called once from app.js during boot.
 * @param {Function} cb
 */
export function setUpdateCallback(cb) {
  onUpdateAvailable = cb;
}

// ── Init ──────────────────────────────────────────────────────────────────────

/**
 * Bootstraps the entire UI: loads data, builds the shell, renders all panels,
 * starts the cross-tab storage sync, and checks the export reminder.
 * @returns {Promise<void>}
 */
/**
 * Applies a colour theme by setting data-theme on <html>.
 * "pink" removes the attribute (default CSS), any other value sets it.
 * @param {string} theme
 */
function applyTheme(theme) {
  if (theme === "pink") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", theme);
  }
}

export async function initUI() {
  try {
    appData = await loadData();
  } catch (err) {
    showGlobalError(err.message);
    return;
  }

  applyTheme(appData.settings.theme || "pink");
  buildShell();
  renderAll();
  setupStorageSync();
  checkExportReminder();
}

/**
 * Reloads data from storage and re-renders all panels.
 * Used after cross-tab storage changes are detected.
 * @returns {Promise<void>}
 */
export async function refreshData() {
  try {
    appData = await loadData();
  } catch (err) {
    showGlobalError(err.message);
    return;
  }
  renderAll();
}

// ── Shell ─────────────────────────────────────────────────────────────────────

/**
 * Injects the top-level HTML skeleton (header, nav, tab panels) into #app
 * and wires up tab-switching and banner button listeners.
 */
function buildShell() {
  const app = document.getElementById("app");
  app.innerHTML = `
    <header class="app-header">
      <h1 class="app-title">TereaTracker</h1>
      <div id="update-banner" class="update-banner hidden" role="alert">
        Update available
        <button id="update-btn" class="btn btn-sm btn-outline">Reload</button>
      </div>
    </header>

    <div id="export-reminder" class="export-reminder hidden" role="status">
      <span>No export in 30+ days — consider backing up your data.</span>
      <button class="btn btn-sm btn-ghost" id="dismiss-reminder">Dismiss</button>
    </div>

    <nav class="tab-bar" role="tablist" aria-label="Main sections">
      <button class="tab-btn active" role="tab" aria-selected="true" data-tab="home" aria-controls="panel-home">Home</button>
      <button class="tab-btn" role="tab" aria-selected="false" data-tab="history" aria-controls="panel-history">History</button>
      <button class="tab-btn" role="tab" aria-selected="false" data-tab="journal" aria-controls="panel-journal">Journal</button>
      <button class="tab-btn" role="tab" aria-selected="false" data-tab="settings" aria-controls="panel-settings">Settings</button>
    </nav>

    <main class="tab-panels">
      <section id="panel-home" class="tab-panel active" role="tabpanel" aria-labelledby="tab-home">
        <div class="home-bento">
          <div class="home-entry-col" id="entry-content"></div>
          <div class="home-stats-col" id="analytics-content"></div>
        </div>
      </section>
      <section id="panel-history" class="tab-panel" role="tabpanel" aria-labelledby="tab-history">
        <div id="history-content"></div>
      </section>
      <section id="panel-journal" class="tab-panel" role="tabpanel" aria-labelledby="tab-journal">
        <div id="journal-content"></div>
      </section>
      <section id="panel-settings" class="tab-panel" role="tabpanel" aria-labelledby="tab-settings">
        <div id="settings-content"></div>
      </section>
    </main>
  `;

  // Tab switching
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchTab(btn.dataset.tab);
    });
  });

  // Update banner
  document.getElementById("update-btn").addEventListener("click", () => {
    if (onUpdateAvailable) onUpdateAvailable();
  });

  // Export reminder dismiss
  document.getElementById("dismiss-reminder").addEventListener("click", () => {
    document.getElementById("export-reminder").classList.add("hidden");
  });
}

/**
 * Activates the given tab, updating aria attributes and CSS classes.
 * @param {string} tab - One of "home" | "history" | "journal" | "settings"
 */
function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const isActive = btn.dataset.tab === tab;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", isActive ? "true" : "false");
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `panel-${tab}`);
  });
}

/** Re-renders every tab panel using the current in-memory `appData`. */
function renderAll() {
  renderEntry();
  renderHistory();
  renderAnalytics();
  renderJournal();
  renderSettings();
}

// ── Update banner ─────────────────────────────────────────────────────────────

/**
 * Makes the "Update available" banner visible if it exists in the DOM.
 * Called by app.js when a new service worker is waiting.
 */
export function showUpdateBanner() {
  const banner = document.getElementById("update-banner");
  if (banner) banner.classList.remove("hidden");
}

// ── Export reminder ───────────────────────────────────────────────────────────

/**
 * Shows the export-reminder banner if the user has logged data but hasn't
 * exported within the last 30 days (or never exported at all).
 * @returns {Promise<void>}
 */
async function checkExportReminder() {
  const ts = await getLastExportTimestamp();
  const days = Object.keys(appData?.days ?? {}).length;
  if (days === 0) return; // nothing logged yet

  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
  const now = Date.now();

  if (ts === null || now - ts > THIRTY_DAYS_MS) {
    const banner = document.getElementById("export-reminder");
    if (banner) banner.classList.remove("hidden");
  }
}

// ── Error display ─────────────────────────────────────────────────────────────

/**
 * Replaces the entire #app contents with a full-screen error message.
 * Used when storage data is corrupted and the app cannot proceed.
 * @param {string} msg
 */
function showGlobalError(msg) {
  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="global-error" role="alert">
      <h2>Data Error</h2>
      <p>${escHtml(msg)}</p>
      <p>Your saved data has not been changed. Please export a backup before proceeding.</p>
    </div>
  `;
}

/**
 * Displays a temporary toast notification that auto-dismisses after 3 seconds.
 * Any previously visible toast is removed first.
 * @param {string} msg
 * @param {'info'|'success'|'error'} [type="info"]
 */
function showToast(msg, type = "info") {
  const existing = document.getElementById("toast");
  if (existing) existing.remove();

  const toast = document.createElement("div");
  toast.id = "toast";
  toast.className = `toast toast-${type}`;
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  toast.textContent = msg;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("toast-fade-out");
    setTimeout(() => toast.remove(), 400);
  }, 3000);
}

// ── Entry screen ──────────────────────────────────────────────────────────────

/**
 * Renders the daily entry form and zero-streak banner into #entry-content,
 * then wires up increment/decrement, date-change, and save event handlers.
 */
function renderEntry() {
  const container = document.getElementById("entry-content");
  if (!container) return;

  const defaultDate = getDefaultDate();
  const today = todayStr();
  const existing = appData.days[defaultDate];
  const streak = getZeroStreak(appData.days);

  container.innerHTML = `
    <div class="entry-card card">
      <h2 class="section-title">How many today?</h2>

      <div class="form-group">
        <label for="entry-date" class="form-label">Date</label>
        <input type="date" id="entry-date" class="form-input"
          value="${defaultDate}"
          max="${today}"
          aria-describedby="entry-date-hint" />
        <span id="entry-date-hint" class="form-hint">No future dates allowed</span>
      </div>

      <div class="count-row">
        <button class="btn btn-round btn-secondary" id="count-dec" aria-label="Decrease count">−</button>
        <div class="count-input-wrap">
          <label for="entry-count" class="sr-only">Number of tereas</label>
          <input type="number" id="entry-count" class="count-input"
            min="0" max="200" step="1"
            value="${existing ? existing.count : 0}"
            aria-label="Number of tereas smoked" />
        </div>
        <button class="btn btn-round btn-secondary" id="count-inc" aria-label="Increase count">+</button>
      </div>

      <div id="entry-existing-note" class="existing-note ${existing ? "" : "hidden"}">
        Already saved: <strong>${existing ? existing.count : 0}</strong> for this date. Saving will replace it.
      </div>

      <button class="btn btn-primary btn-full" id="save-btn">Save</button>
      <div id="entry-error" class="form-error hidden" role="alert"></div>
    </div>

    <div class="streak-banner" aria-label="Zero-terea streak">
      <span class="streak-count">${streak} 🔥</span>
      <span class="streak-label">day${streak !== 1 ? "s" : ""} with no tereas</span>
    </div>
  `;

  const dateInput = document.getElementById("entry-date");
  const countInput = document.getElementById("entry-count");
  const decBtn = document.getElementById("count-dec");
  const incBtn = document.getElementById("count-inc");
  const saveBtn = document.getElementById("save-btn");
  const existingNote = document.getElementById("entry-existing-note");
  const entryError = document.getElementById("entry-error");

  function updateExistingNote() {
    const dateVal = dateInput.value;
    const ex = appData.days[dateVal];
    if (ex) {
      existingNote.classList.remove("hidden");
      existingNote.innerHTML = `Already saved: <strong>${ex.count}</strong> for this date. Saving will replace it.`;
      countInput.value = ex.count;
    } else {
      existingNote.classList.add("hidden");
      countInput.value = 0;
    }
  }

  dateInput.addEventListener("change", updateExistingNote);

  decBtn.addEventListener("click", () => {
    const v = parseInt(countInput.value, 10);
    if (!isNaN(v) && v > 0) countInput.value = v - 1;
  });

  incBtn.addEventListener("click", () => {
    const v = parseInt(countInput.value, 10);
    if (!isNaN(v) && v < 200) countInput.value = v + 1;
  });

  countInput.addEventListener("input", () => {
    // Clamp inline
    let v = parseInt(countInput.value, 10);
    if (isNaN(v)) return;
    if (v < 0) countInput.value = 0;
    if (v > 200) countInput.value = 200;
  });

  saveBtn.addEventListener("click", async () => {
    entryError.classList.add("hidden");

    const dateVal = dateInput.value;
    if (!dateVal || dateVal > todayStr()) {
      showEntryError("Date cannot be in the future.");
      return;
    }

    const rawCount = countInput.value.trim();
    const count = parseInt(rawCount, 10);
    if (isNaN(count) || !Number.isInteger(count) || count < 0 || count > 200) {
      showEntryError("Please enter a whole number between 0 and 200.");
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = "Saving…";

    try {
      await saveDay(dateVal, count);
      appData = await loadData();
      showToast("Saved!", "success");
      renderAll();
      checkExportReminder();
    } catch (err) {
      showEntryError(err.message);
      saveBtn.disabled = false;
      saveBtn.textContent = "Save";
    }
  });

  function showEntryError(msg) {
    entryError.textContent = msg;
    entryError.classList.remove("hidden");
    saveBtn.disabled = false;
    saveBtn.textContent = "Save";
  }
}

// ── History ───────────────────────────────────────────────────────────────────

/**
 * Renders the full history list (sorted newest-first), a missing-days callout,
 * and edit/delete buttons into #history-content.
 */
function renderHistory() {
  const container = document.getElementById("history-content");
  if (!container) return;

  const days = appData.days;
  const sortedKeys = Object.keys(days).sort().reverse();
  const missing = getMissingDays(days);

  let html = `<div class="history-wrap">`;

  if (sortedKeys.length === 0) {
    html += `<p class="empty-state">No entries yet. Log your first day above.</p>`;
  } else {
    // Missing days callout
    if (missing.length > 0) {
      html += `
        <div class="missing-callout card" role="note">
          <strong>${missing.length} day${missing.length !== 1 ? "s" : ""} without an entry</strong>
          since your first log.
          <details class="missing-details">
            <summary>Show missing dates</summary>
            <ul class="missing-list">
              ${missing
                .slice()
                .reverse()
                .map(
                  (d) =>
                    `<li>${formatDate(d)} <button class="btn btn-sm btn-ghost fill-day-btn" data-date="${d}">Log this day</button></li>`
                )
                .join("")}
            </ul>
          </details>
        </div>
      `;
    }

    html += `<ul class="history-list" aria-label="Logged days">`;
    for (const key of sortedKeys) {
      const entry = days[key];
      const moneyEuros = (entry.count * entry.packPriceCents) / entry.packSize / 100;
      html += `
        <li class="history-item card" data-date="${key}">
          <div class="history-item-info">
            <span class="history-date">${formatDate(key)}</span>
            <span class="history-count">${entry.count} terea${entry.count !== 1 ? "s" : ""}</span>
            <span class="history-money">${formatMoney(moneyEuros)}</span>
          </div>
          <div class="history-item-actions">
            <button class="btn btn-sm btn-secondary edit-day-btn" data-date="${key}" aria-label="Edit ${formatDate(key)}">Edit</button>
            <button class="btn btn-sm btn-danger delete-day-btn" data-date="${key}" aria-label="Delete ${formatDate(key)}">Delete</button>
          </div>
        </li>
      `;
    }
    html += `</ul>`;
  }

  html += `</div>`;
  container.innerHTML = html;

  // Fill-day shortcuts from missing list
  container.querySelectorAll(".fill-day-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchTab("home");
      setTimeout(() => {
        const dateInput = document.getElementById("entry-date");
        if (dateInput) {
          dateInput.value = btn.dataset.date;
          dateInput.dispatchEvent(new Event("change"));
        }
      }, 50);
    });
  });

  // Edit buttons
  container.querySelectorAll(".edit-day-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchTab("home");
      setTimeout(() => {
        const dateInput = document.getElementById("entry-date");
        if (dateInput) {
          dateInput.value = btn.dataset.date;
          dateInput.dispatchEvent(new Event("change"));
        }
      }, 50);
    });
  });

  // Delete buttons
  container.querySelectorAll(".delete-day-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const dateStr = btn.dataset.date;
      const confirmed = confirm(`Delete entry for ${formatDate(dateStr)}?`);
      if (!confirmed) return;
      try {
        await deleteDay(dateStr);
        appData = await loadData();
        showToast("Entry deleted.", "info");
        renderAll();
      } catch (err) {
        showToast("Error: " + err.message, "error");
      }
    });
  });
}

// ── Analytics ─────────────────────────────────────────────────────────────────

/**
 * Renders all analytics panels (all-time stats, period stats, comparison,
 * bar chart, and projections) into #analytics-content and attaches
 * range/projection-mode toggle listeners.
 */
function renderAnalytics() {
  const container = document.getElementById("analytics-content");
  if (!container) return;

  const days = appData.days;
  const settings = appData.settings;

  const allTime = getAllTimeStats(days);
  const weekStats = getPeriodStats(days, "week");
  const monthStats = getPeriodStats(days, "month");
  const yearStats = getPeriodStats(days, "year");
  const comparison = getComparison(days);
  const projection = getProjection(days, settings, projectionMode);
  const chartData = getChartData(days, chartRange);

  let html = `<div class="analytics-wrap">`;

  // All-time summary
  html += `
    <section class="card stat-card" aria-label="All-time statistics">
      <h2 class="section-title">All Time</h2>
      <div class="stat-grid">
        <div class="stat-item">
          <span class="stat-value">${allTime.totalCount}</span>
          <span class="stat-label">Total tereas</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">${formatMoney(allTime.totalMoneyEuros)}</span>
          <span class="stat-label">Total spent</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">${allTime.loggedDays}</span>
          <span class="stat-label">Days logged</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">${allTime.missingDays}</span>
          <span class="stat-label">Days missing</span>
        </div>
        ${
          allTime.averagePerLoggedDay !== null
            ? `<div class="stat-item">
              <span class="stat-value">${allTime.averagePerLoggedDay.toFixed(1)}</span>
              <span class="stat-label">Avg per logged day</span>
            </div>`
            : ""
        }
        ${
          allTime.highestDay
            ? `<div class="stat-item">
              <span class="stat-value">${allTime.highestDay.count}</span>
              <span class="stat-label">Highest (${formatDate(allTime.highestDay.date)})</span>
            </div>`
            : ""
        }
        ${
          allTime.lowestDay && allTime.loggedDays > 1
            ? `<div class="stat-item">
              <span class="stat-value">${allTime.lowestDay.count}</span>
              <span class="stat-label">Lowest (${formatDate(allTime.lowestDay.date)})</span>
            </div>`
            : ""
        }
      </div>
    </section>
  `;

  // Period stats
  html += `
    <section class="card stat-card" aria-label="Period statistics">
      <h2 class="section-title">Periods</h2>
      <div class="period-grid">
        ${renderPeriodCard("This Week", weekStats)}
        ${renderPeriodCard("This Month", monthStats)}
        ${renderPeriodCard("This Year", yearStats)}
      </div>
    </section>
  `;

  // Comparison
  html += `
    <section class="card stat-card" aria-label="Last 7 days vs prior 7 days">
      <h2 class="section-title">Last 7 vs Prior 7 Days</h2>
      <div class="comparison-grid">
        <div class="comparison-col">
          <span class="comparison-label">Last 7 days</span>
          <span class="comparison-value">${comparison.last7Count} tereas</span>
          <span class="comparison-avg">${comparison.last7Avg !== null ? comparison.last7Avg.toFixed(1) + " avg/day" : "No data"}</span>
          <span class="comparison-logged">${comparison.last7Logged} days logged</span>
        </div>
        <div class="comparison-sep" aria-hidden="true">vs</div>
        <div class="comparison-col">
          <span class="comparison-label">Prior 7 days</span>
          <span class="comparison-value">${comparison.prior7Count} tereas</span>
          <span class="comparison-avg">${comparison.prior7Avg !== null ? comparison.prior7Avg.toFixed(1) + " avg/day" : "No data"}</span>
          <span class="comparison-logged">${comparison.prior7Logged} days logged</span>
        </div>
      </div>
      ${renderComparisonDelta(comparison)}
    </section>
  `;

  // Chart
  html += `
    <section class="card stat-card" aria-label="Bar chart">
      <h2 class="section-title">Chart</h2>
      <div class="chart-range-btns" role="group" aria-label="Chart range">
        <button class="btn btn-sm ${chartRange === "7d" ? "btn-primary" : "btn-secondary"}" data-range="7d">7 Days</button>
        <button class="btn btn-sm ${chartRange === "30d" ? "btn-primary" : "btn-secondary"}" data-range="30d">30 Days</button>
        <button class="btn btn-sm ${chartRange === "12mo" ? "btn-primary" : "btn-secondary"}" data-range="12mo">12 Months</button>
      </div>
      <div id="chart-container" class="chart-container">
        ${renderBarChart(chartData, chartRange)}
      </div>
    </section>
  `;

  // Projections
  html += renderProjections(projection, settings);

  html += `</div>`;
  container.innerHTML = html;

  // Chart range buttons
  container.querySelectorAll(".chart-range-btns button").forEach((btn) => {
    btn.addEventListener("click", () => {
      chartRange = btn.dataset.range;
      renderAnalytics();
    });
  });

  // Projection mode toggle
  container.querySelectorAll(".proj-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      projectionMode = btn.dataset.projMode;
      renderAnalytics();
    });
  });
}

/**
 * Returns the HTML string for a single period summary card.
 * @param {string} label - Display title (e.g. "This Week")
 * @param {{count: number, moneyEuros: number, loggedDays: number}} stats
 * @returns {string}
 */
function renderPeriodCard(label, stats) {
  return `
    <div class="period-card">
      <span class="period-label">${label}</span>
      <span class="period-value">${stats.count}</span>
      <span class="period-sub">tereas</span>
      <span class="period-money">${formatMoney(stats.moneyEuros)}</span>
      <span class="period-logged">${stats.loggedDays} days logged</span>
    </div>
  `;
}

/**
 * Returns an HTML paragraph describing the percentage change between the last
 * 7-day average and the prior 7-day average. Returns an empty string if either
 * window has no data, or if the difference is negligible (< 0.05/day).
 * @param {{last7Avg: number|null, prior7Avg: number|null}} cmp
 * @returns {string}
 */
function renderComparisonDelta(cmp) {
  if (cmp.last7Avg === null || cmp.prior7Avg === null) return "";
  const diff = cmp.last7Avg - cmp.prior7Avg;
  if (Math.abs(diff) < 0.05) {
    return `<p class="comparison-delta neutral">About the same as the prior period.</p>`;
  }
  const pct = Math.abs((diff / cmp.prior7Avg) * 100).toFixed(0);
  const dir = diff > 0 ? "up" : "down";
  const sign = diff > 0 ? "+" : "−";
  return `<p class="comparison-delta ${dir}">${sign}${Math.abs(diff).toFixed(1)}/day compared to prior period (${sign}${pct}%).</p>`;
}

// ── Projections ───────────────────────────────────────────────────────────────

/**
 * Returns the HTML string for the projections card, including the
 * 30d/all-time mode toggle and a table of future estimates.
 * Shows an eligibility note if there are too few logged days.
 * @param {object} proj - Return value of getProjection()
 * @param {{packPriceCents: number, packSize: number}} settings
 * @returns {string}
 */
function renderProjections(proj, settings) {
  const toggleHtml = `
    <div class="proj-toggle" role="group" aria-label="Projection basis">
      <button class="proj-toggle-btn ${projectionMode === "30d" ? "active" : ""}" data-proj-mode="30d">Last 30 days</button>
      <button class="proj-toggle-btn ${projectionMode === "alltime" ? "active" : ""}" data-proj-mode="alltime">All time</button>
    </div>
  `;

  if (!proj.eligible) {
    return `
      <section class="card stat-card" aria-label="Projections">
        <h2 class="section-title">If Things Keep Going</h2>
        ${toggleHtml}
        <p class="projection-note">
          ${projectionMode === "30d"
            ? `Need ${proj.neededMore} more logged day${proj.neededMore !== 1 ? "s" : ""} in the last 30 days to show projections. Currently ${proj.loggedInWindow} of 7 required.`
            : `No data logged yet.`}
        </p>
      </section>
    `;
  }

  function projRow(label, p) {
    if (!p) return "";
    return `
      <tr>
        <td>${label}</td>
        <td>${p.cigarettes.toLocaleString()}</td>
        <td>${p.packs.toFixed(1)}</td>
        <td>${formatMoney(p.moneyEuros)}</td>
      </tr>
    `;
  }

  const basisNote = projectionMode === "30d"
    ? `${proj.avgPerDay.toFixed(1)} tereas/day average over last 30 days`
    : `${proj.avgPerDay.toFixed(1)} tereas/day average over all logged days`;

  return `
    <section class="card stat-card" aria-label="Projections">
      <h2 class="section-title">If Things Keep Going</h2>
      ${toggleHtml}
      <p class="projection-note">Estimates based on ${basisNote}. These are estimates only.</p>
      <div class="table-wrap">
        <table class="proj-table" aria-label="Projections table">
          <thead>
            <tr>
              <th scope="col">Period</th>
              <th scope="col">Tereas</th>
              <th scope="col">Packs</th>
              <th scope="col">Cost</th>
            </tr>
          </thead>
          <tbody>
            ${projRow("Next 30 days", proj.proj30d)}
            ${projRow("Next year", proj.proj1y)}
            ${projRow("Next 5 years", proj.proj5y)}
            ${projRow("Next 10 years", proj.proj10y)}
            ${projRow("Next 20 years", proj.proj20y)}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

// ── Bar chart (SVG) ───────────────────────────────────────────────────────────

/**
 * Builds an inline SVG bar chart from the given chart data points.
 * Returns an empty-state paragraph if `data` is empty.
 * @param {Array<{label: string, value: number|null, isMissing: boolean}>} data
 * @param {'7d'|'30d'|'12mo'} range - Controls label density and bar gap.
 * @returns {string} SVG markup string
 */
function renderBarChart(data, range) {
  if (data.length === 0) {
    return `<p class="empty-state">No data to chart.</p>`;
  }

  const W = 600;
  const H = 220;
  const paddingLeft = 36;
  const paddingRight = 10;
  const paddingTop = 16;
  const paddingBottom = 48;
  const chartW = W - paddingLeft - paddingRight;
  const chartH = H - paddingTop - paddingBottom;

  const values = data.map((d) => d.value ?? 0);
  const maxVal = Math.max(...values, 1);

  // Grid lines
  const gridLines = 4;
  let gridHtml = "";
  for (let i = 0; i <= gridLines; i++) {
    const y = paddingTop + chartH - (i / gridLines) * chartH;
    const label = Math.round((i / gridLines) * maxVal);
    gridHtml += `
      <line x1="${paddingLeft}" y1="${y}" x2="${W - paddingRight}" y2="${y}"
        stroke="var(--color-grid)" stroke-width="1" />
      <text x="${paddingLeft - 4}" y="${y + 4}" text-anchor="end"
        font-size="10" fill="var(--color-text-muted)">${label}</text>
    `;
  }

  const barCount = data.length;
  const barGap = range === "30d" ? 2 : range === "12mo" ? 3 : 6;
  const barW = Math.max(2, (chartW - barGap * (barCount - 1)) / barCount);

  let barsHtml = "";
  let labelsHtml = "";

  data.forEach((d, i) => {
    const x = paddingLeft + i * (barW + barGap);
    const val = d.value ?? 0;
    const barH = Math.max(2, (val / maxVal) * chartH);
    const y = paddingTop + chartH - barH;

    const fill = d.isMissing
      ? "var(--color-bar-missing)"
      : "var(--color-primary)";
    const opacity = d.isMissing ? "0.3" : "1";

    barsHtml += `
      <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}"
        width="${barW.toFixed(1)}" height="${barH.toFixed(1)}"
        fill="${fill}" opacity="${opacity}" rx="2"
        aria-label="${d.label}: ${d.value !== null ? d.value : "no entry"}" />
    `;

    // Labels — skip some for 30d
    const showLabel =
      range === "7d" ||
      range === "12mo" ||
      (range === "30d" && i % 5 === 0);
    if (showLabel) {
      const lx = x + barW / 2;
      labelsHtml += `
        <text x="${lx.toFixed(1)}" y="${H - paddingBottom + 14}"
          text-anchor="middle" font-size="9" fill="var(--color-text-muted)"
          transform="rotate(-30, ${lx.toFixed(1)}, ${H - paddingBottom + 14})">${d.label}</text>
      `;
    }
  });

  // Legend
  const legendHtml = `
    <text x="${paddingLeft}" y="${H - 4}" font-size="9" fill="var(--color-text-muted)">
      Faded = no entry recorded
    </text>
  `;

  return `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart of tereas"
      class="bar-chart" style="width:100%;height:auto;overflow:visible">
      ${gridHtml}
      ${barsHtml}
      ${labelsHtml}
      ${legendHtml}
    </svg>
  `;
}

// ── Journal ───────────────────────────────────────────────────────────────────

/**
 * Renders the journal editor, past-entries list, and triggers section into
 * #journal-content, then attaches all relevant event listeners.
 */
function renderJournal() {
  const container = document.getElementById("journal-content");
  if (!container) return;

  const journal = appData.journal || {};
  const triggers = appData.triggers || [];
  const today = todayStr();
  const sortedKeys = Object.keys(journal).sort().reverse();

  container.innerHTML = `
    <div class="journal-wrap">

      <section class="card journal-card">
        <h2 class="section-title">Daily Journal</h2>
        <p class="settings-note">Write a note for any day. Saving an empty entry removes it.</p>

        <div class="form-group">
          <label for="journal-date" class="form-label">Date</label>
          <input type="date" id="journal-date" class="form-input"
            value="${today}" max="${today}" />
        </div>

        <div class="form-group">
          <label for="journal-text" class="form-label">Entry</label>
          <textarea id="journal-text" class="form-input journal-textarea"
            rows="4" placeholder="How has your quitting journey been?">${escHtml(journal[today] || "")}</textarea>
        </div>

        <button class="btn btn-primary" id="journal-save-btn">Save entry</button>
        <div id="journal-error" class="form-error hidden" role="alert"></div>
      </section>

      <section class="card journal-card">
        <h2 class="section-title">Past entries</h2>
        ${sortedKeys.length === 0
          ? `<p class="empty-state">No journal entries yet.</p>`
          : `<ul class="journal-list">
              ${sortedKeys.map(k => `
                <li class="journal-item">
                  <div class="journal-item-header">
                    <span class="journal-item-date">${formatDate(k)}</span>
                    <button class="btn btn-sm btn-danger journal-delete-btn" data-date="${k}" aria-label="Delete entry for ${formatDate(k)}">Delete</button>
                  </div>
                  <p class="journal-item-text">${escHtml(journal[k])}</p>
                </li>`).join("")}
            </ul>`}
      </section>

      <section class="card journal-card">
        <h2 class="section-title">Triggers</h2>
        <p class="settings-note">Things that make you want to smoke a terea.</p>

        <div class="trigger-add-row">
          <input type="text" id="trigger-input" class="form-input" placeholder="e.g. After coffee" maxlength="120" />
          <button class="btn btn-primary" id="trigger-add-btn">Add</button>
        </div>
        <div id="trigger-error" class="form-error hidden" role="alert"></div>

        ${triggers.length === 0
          ? `<p class="empty-state" style="margin-top:var(--space-md)">No triggers added yet.</p>`
          : `<ul class="trigger-list">
              ${triggers.map((t, i) => `
                <li class="trigger-item">
                  <span class="trigger-text">${escHtml(t)}</span>
                  <button class="btn btn-sm btn-danger trigger-delete-btn" data-index="${i}" aria-label="Delete trigger">✕</button>
                </li>`).join("")}
            </ul>`}
      </section>

    </div>
  `;

  // Date change → prefill textarea with existing entry
  const dateInput = document.getElementById("journal-date");
  const textArea = document.getElementById("journal-text");
  dateInput.addEventListener("change", () => {
    textArea.value = journal[dateInput.value] || "";
  });

  // Save journal entry
  document.getElementById("journal-save-btn").addEventListener("click", async () => {
    const errEl = document.getElementById("journal-error");
    errEl.classList.add("hidden");
    try {
      await saveJournalEntry(dateInput.value, textArea.value);
      appData = await loadData();
      showToast("Entry saved.", "success");
      renderJournal();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
    }
  });

  // Delete journal entry
  container.querySelectorAll(".journal-delete-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!confirm(`Delete journal entry for ${formatDate(btn.dataset.date)}?`)) return;
      try {
        await deleteJournalEntry(btn.dataset.date);
        appData = await loadData();
        showToast("Entry deleted.", "info");
        renderJournal();
      } catch (err) {
        showToast("Error: " + err.message, "error");
      }
    });
  });

  // Add trigger
  const triggerInput = document.getElementById("trigger-input");
  const triggerErrEl = document.getElementById("trigger-error");
  document.getElementById("trigger-add-btn").addEventListener("click", async () => {
    triggerErrEl.classList.add("hidden");
    try {
      await addTrigger(triggerInput.value);
      appData = await loadData();
      triggerInput.value = "";
      renderJournal();
    } catch (err) {
      triggerErrEl.textContent = err.message;
      triggerErrEl.classList.remove("hidden");
    }
  });
  triggerInput.addEventListener("keydown", e => {
    if (e.key === "Enter") document.getElementById("trigger-add-btn").click();
  });

  // Delete trigger
  container.querySelectorAll(".trigger-delete-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      try {
        await deleteTrigger(Number(btn.dataset.index));
        appData = await loadData();
        renderJournal();
      } catch (err) {
        showToast("Error: " + err.message, "error");
      }
    });
  });
}

// ── Settings ──────────────────────────────────────────────────────────────────

/**
 * Renders the settings panel (pack price/size, export/import, demo data) into
 * #settings-content and wires up all form submission and file-input handlers.
 */
function renderSettings() {
  const container = document.getElementById("settings-content");
  if (!container) return;

  const s = appData.settings;
  const priceEuros = (s.packPriceCents / 100).toFixed(2);

  container.innerHTML = `
    <div class="settings-wrap">
      <section class="card settings-card">
        <h2 class="section-title">Pack Settings</h2>
        <p class="settings-note">New prices apply only to future saves. Editing an old day keeps its original price.</p>

        <div class="form-group">
          <label for="pack-price" class="form-label">Pack price (€)</label>
          <input type="number" id="pack-price" class="form-input"
            min="0.01" step="0.01" value="${priceEuros}"
            aria-describedby="pack-price-hint" />
          <span id="pack-price-hint" class="form-hint">Price per pack in euros</span>
        </div>

        <div class="form-group">
          <label for="pack-size" class="form-label">Cigarettes per pack</label>
          <input type="number" id="pack-size" class="form-input"
            min="1" max="100" step="1" value="${s.packSize}"
            aria-describedby="pack-size-hint" />
          <span id="pack-size-hint" class="form-hint">Usually 20</span>
        </div>

        <button class="btn btn-primary" id="save-settings-btn">Save Settings</button>
        <div id="settings-error" class="form-error hidden" role="alert"></div>
        <div id="settings-success" class="form-success hidden" role="status"></div>
      </section>

      <section class="card settings-card">
        <h2 class="section-title">Appearance</h2>
        <p class="settings-note">Choose the app colour theme.</p>
        <div class="theme-picker" role="radiogroup" aria-label="Colour theme">
          <label class="theme-option ${(s.theme || "pink") === "pink" ? "active" : ""}">
            <input type="radio" name="theme" value="pink" class="sr-only" ${(s.theme || "pink") === "pink" ? "checked" : ""} />
            <span class="theme-swatch theme-swatch-pink"></span>
            <span class="theme-label">Pink</span>
          </label>
          <label class="theme-option ${(s.theme || "pink") === "green" ? "active" : ""}">
            <input type="radio" name="theme" value="green" class="sr-only" ${(s.theme || "pink") === "green" ? "checked" : ""} />
            <span class="theme-swatch theme-swatch-green"></span>
            <span class="theme-label">Green</span>
          </label>
        </div>
      </section>

      <section class="card settings-card">
        <h2 class="section-title">Data</h2>

        <div class="data-actions">
          <button class="btn btn-secondary" id="export-btn">Export to JSON</button>
          <label class="btn btn-secondary" for="import-file" style="cursor:pointer;">Import from JSON</label>
          <input type="file" id="import-file" accept=".json,application/json" class="sr-only" aria-label="Import JSON file" />
        </div>
        <div id="import-status" class="form-hint" role="status"></div>

        <hr class="settings-divider" />
        <h3 class="settings-sub-title">Demo</h3>
        <p class="settings-note">Loads 90 days of sample data so you can preview all stats. Only works when no data has been saved yet.</p>
        <button class="btn btn-ghost" id="demo-btn">Load demo data</button>
      </section>
    </div>
  `;

  // Theme picker — instant save on change
  container.querySelectorAll("input[name='theme']").forEach(radio => {
    radio.addEventListener("change", async () => {
      if (!radio.checked) return;
      await saveTheme(radio.value);
      appData = await loadData();
      applyTheme(radio.value);
      // Update active class on labels without full re-render
      container.querySelectorAll(".theme-option").forEach(opt => {
        opt.classList.toggle("active", opt.querySelector("input").value === radio.value);
      });
    });
  });

  // Save settings
  document.getElementById("save-settings-btn").addEventListener("click", async () => {
    const priceInput = document.getElementById("pack-price");
    const sizeInput = document.getElementById("pack-size");
    const errEl = document.getElementById("settings-error");
    const successEl = document.getElementById("settings-success");
    errEl.classList.add("hidden");
    successEl.classList.add("hidden");

    const priceVal = parseFloat(priceInput.value);
    const sizeVal = parseInt(sizeInput.value, 10);

    if (isNaN(priceVal) || priceVal <= 0) {
      errEl.textContent = "Please enter a valid pack price greater than 0.";
      errEl.classList.remove("hidden");
      return;
    }
    if (isNaN(sizeVal) || sizeVal < 1 || sizeVal > 100) {
      errEl.textContent = "Pack size must be between 1 and 100.";
      errEl.classList.remove("hidden");
      return;
    }

    try {
      await saveSettings({
        packPriceCents: Math.round(priceVal * 100),
        packSize: sizeVal,
      });
      appData = await loadData();
      successEl.textContent = "Settings saved.";
      successEl.classList.remove("hidden");
      renderAll();
    } catch (err) {
      errEl.textContent = "Error: " + err.message;
      errEl.classList.remove("hidden");
    }
  });

  // Export
  document.getElementById("export-btn").addEventListener("click", async () => {
    try {
      await exportToJSON();
      showToast("Export downloaded.", "success");
      // Hide reminder
      document.getElementById("export-reminder")?.classList.add("hidden");
    } catch (err) {
      showToast("Export failed: " + err.message, "error");
    }
  });

  // Import
  document.getElementById("import-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const statusEl = document.getElementById("import-status");
    statusEl.textContent = "Validating…";

    try {
      const result = await importFromJSON(file, conflictResolverUI);
      appData = await loadData();
      statusEl.textContent = `Import complete: ${result.added} added, ${result.merged} replaced, ${result.skipped} skipped.`;
      renderAll();
      showToast(`Import complete: ${result.added + result.merged} days imported.`, "success");
    } catch (err) {
      statusEl.textContent = "Import failed: " + err.message;
      showToast("Import failed: " + err.message, "error");
    }
    // Reset input
    e.target.value = "";
  });

  // Demo data
  document.getElementById("demo-btn").addEventListener("click", async () => {
    if (Object.keys(appData.days).length > 0) {
      showToast("Demo data only loads when no data has been saved yet.", "error");
      return;
    }
    try {
      await seedDemoData();
      appData = await loadData();
      renderAll();
      showToast("Demo data loaded.", "success");
    } catch (err) {
      showToast("Failed to load demo data: " + err.message, "error");
    }
  });
}

/** Conflict resolver for import — uses confirm dialog */
async function conflictResolverUI(dateStr, existing, incoming) {
  const msg = `Conflict for ${formatDate(dateStr)}:\n` +
    `  Existing: ${existing.count} tereas\n` +
    `  Incoming: ${incoming.count} tereas\n\n` +
    `Click OK to keep incoming, Cancel to keep existing.`;
  return confirm(msg) ? "replace" : "keep";
}

// ── Multi-window sync ─────────────────────────────────────────────────────────

/**
 * Subscribes to cross-tab localStorage changes and re-renders the UI when
 * another window writes to the same storage key.
 */
function setupStorageSync() {
  listenForStorageChanges(async () => {
    try {
      appData = await loadData();
      renderAll();
    } catch {
      // Ignore if damaged in another window
    }
  });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Formats a "YYYY-MM-DD" string as a human-readable locale date
 * including weekday, day, month, and year (e.g. "Mon, 1 Jan 2024").
 * @param {string} str
 * @returns {string}
 */
function formatDate(str) {
  const d = parseDateStr(str);
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Formats a euro amount using the browser's locale currency formatter (EUR).
 * @param {number} euros
 * @returns {string}
 */
function formatMoney(euros) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
  }).format(euros);
}

/**
 * Escapes `&`, `<`, `>`, and `"` in a string so it can be safely embedded in HTML.
 * @param {string} str
 * @returns {string}
 */
function escHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
