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
  saveLanguage,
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

import { t, setLanguage, getLanguage } from "./i18n.js";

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

/**
 * Bootstraps the entire UI: loads data, builds the shell, renders all panels,
 * starts the cross-tab storage sync, and checks the export reminder.
 * @returns {Promise<void>}
 */
export async function initUI() {
  try {
    appData = await loadData();
  } catch (err) {
    showGlobalError(err.message);
    return;
  }

  setLanguage(appData.settings.language || "en");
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
        ${t("update_available")}
        <button id="update-btn" class="btn btn-sm btn-outline">${t("update_reload")}</button>
      </div>
    </header>

    <div id="export-reminder" class="export-reminder hidden" role="status">
      <span>${t("export_reminder")}</span>
      <button class="btn btn-sm btn-ghost" id="dismiss-reminder">${t("export_reminder_dismiss")}</button>
    </div>

    <nav class="tab-bar" role="tablist" aria-label="Main sections">
      <button class="tab-btn active" role="tab" aria-selected="true" data-tab="home" aria-controls="panel-home">${t("tab_home")}</button>
      <button class="tab-btn" role="tab" aria-selected="false" data-tab="history" aria-controls="panel-history">${t("tab_history")}</button>
      <button class="tab-btn" role="tab" aria-selected="false" data-tab="journal" aria-controls="panel-journal">${t("tab_journal")}</button>
      <button class="tab-btn" role="tab" aria-selected="false" data-tab="settings" aria-controls="panel-settings">${t("tab_settings")}</button>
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
      <h2>${t("error_title")}</h2>
      <p>${escHtml(msg)}</p>
      <p>${t("error_body")}</p>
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

  const streakDaysStr = streak === 1
    ? t("streak_days_one")
    : t("streak_days_other", { count: streak });

  container.innerHTML = `
    <div class="entry-card card">
      <h2 class="section-title">${t("entry_title")}</h2>

      <div class="form-group">
        <label for="entry-date" class="form-label">${t("entry_date_label")}</label>
        <input type="date" id="entry-date" class="form-input"
          value="${defaultDate}"
          max="${today}"
          aria-describedby="entry-date-hint" />
        <span id="entry-date-hint" class="form-hint">${t("entry_date_hint")}</span>
      </div>

      <div class="count-row">
        <button class="btn btn-round btn-secondary" id="count-dec" aria-label="${t("entry_dec_aria")}">−</button>
        <div class="count-input-wrap">
          <label for="entry-count" class="sr-only">${t("entry_count_aria")}</label>
          <input type="number" id="entry-count" class="count-input"
            min="0" max="200" step="1"
            value="${existing ? existing.count : 0}"
            aria-label="${t("entry_count_aria")}" />
        </div>
        <button class="btn btn-round btn-secondary" id="count-inc" aria-label="${t("entry_inc_aria")}">+</button>
      </div>

      <div id="entry-existing-note" class="existing-note ${existing ? "" : "hidden"}">
        ${t("entry_existing_note", { count: existing ? existing.count : 0 })}
      </div>

      <button class="btn btn-primary btn-full" id="save-btn">${t("entry_save")}</button>
      <div id="entry-error" class="form-error hidden" role="alert"></div>
    </div>

    <div class="streak-banner" aria-label="Zero-terea streak">
      <span class="streak-count">${streak} 🔥</span>
      <span class="streak-label">${streakDaysStr} ${t("streak_label")}</span>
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
      existingNote.innerHTML = t("entry_existing_note", { count: ex.count });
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
      showEntryError(t("entry_error_future"));
      return;
    }

    const rawCount = countInput.value.trim();
    const count = parseInt(rawCount, 10);
    if (isNaN(count) || !Number.isInteger(count) || count < 0 || count > 200) {
      showEntryError(t("entry_error_count"));
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = t("entry_saving");

    try {
      await saveDay(dateVal, count);
      appData = await loadData();
      showToast(t("entry_saved"), "success");
      renderAll();
      checkExportReminder();
    } catch (err) {
      showEntryError(err.message);
      saveBtn.disabled = false;
      saveBtn.textContent = t("entry_save");
    }
  });

  function showEntryError(msg) {
    entryError.textContent = msg;
    entryError.classList.remove("hidden");
    saveBtn.disabled = false;
    saveBtn.textContent = t("entry_save");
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
    html += `<p class="empty-state">${t("history_empty")}</p>`;
  } else {
    // Missing days callout
    if (missing.length > 0) {
      const missingLabel = missing.length === 1
        ? t("history_missing_one")
        : t("history_missing_other", { count: missing.length });
      html += `
        <div class="missing-callout card" role="note">
          <strong>${missingLabel}</strong>
          ${t("history_missing_since")}
          <details class="missing-details">
            <summary>${t("history_show_missing")}</summary>
            <ul class="missing-list">
              ${missing
                .slice()
                .reverse()
                .map(
                  (d) =>
                    `<li>${formatDate(d)} <button class="btn btn-sm btn-ghost fill-day-btn" data-date="${d}">${t("history_log_this_day")}</button></li>`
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
      const tereaLabel = entry.count === 1
        ? t("history_terea_one", { count: entry.count })
        : t("history_terea_other", { count: entry.count });
      html += `
        <li class="history-item card" data-date="${key}">
          <div class="history-item-info">
            <span class="history-date">${formatDate(key)}</span>
            <span class="history-count">${tereaLabel}</span>
            <span class="history-money">${formatMoney(moneyEuros)}</span>
          </div>
          <div class="history-item-actions">
            <button class="btn btn-sm btn-secondary edit-day-btn" data-date="${key}" aria-label="${t("history_edit")} ${formatDate(key)}">${t("history_edit")}</button>
            <button class="btn btn-sm btn-danger delete-day-btn" data-date="${key}" aria-label="${t("history_delete")} ${formatDate(key)}">${t("history_delete")}</button>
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
      const confirmed = confirm(t("history_delete_confirm", { date: formatDate(dateStr) }));
      if (!confirmed) return;
      try {
        await deleteDay(dateStr);
        appData = await loadData();
        showToast(t("history_deleted"), "info");
        renderAll();
      } catch (err) {
        showToast(t("error_prefix", { message: err.message }), "error");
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
      <h2 class="section-title">${t("stats_alltime_title")}</h2>
      <div class="stat-grid">
        <div class="stat-item">
          <span class="stat-value">${allTime.totalCount}</span>
          <span class="stat-label">${t("stats_total_tereas")}</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">${formatMoney(allTime.totalMoneyEuros)}</span>
          <span class="stat-label">${t("stats_total_spent")}</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">${allTime.loggedDays}</span>
          <span class="stat-label">${t("stats_days_logged")}</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">${allTime.missingDays}</span>
          <span class="stat-label">${t("stats_days_missing")}</span>
        </div>
        ${
          allTime.averagePerLoggedDay !== null
            ? `<div class="stat-item">
              <span class="stat-value">${allTime.averagePerLoggedDay.toFixed(1)}</span>
              <span class="stat-label">${t("stats_avg_per_day")}</span>
            </div>`
            : ""
        }
        ${
          allTime.highestDay
            ? `<div class="stat-item">
              <span class="stat-value">${allTime.highestDay.count}</span>
              <span class="stat-label">${t("stats_highest", { date: formatDate(allTime.highestDay.date) })}</span>
            </div>`
            : ""
        }
        ${
          allTime.lowestDay && allTime.loggedDays > 1
            ? `<div class="stat-item">
              <span class="stat-value">${allTime.lowestDay.count}</span>
              <span class="stat-label">${t("stats_lowest", { date: formatDate(allTime.lowestDay.date) })}</span>
            </div>`
            : ""
        }
      </div>
    </section>
  `;

  // Period stats
  html += `
    <section class="card stat-card" aria-label="Period statistics">
      <h2 class="section-title">${t("stats_periods_title")}</h2>
      <div class="period-grid">
        ${renderPeriodCard(t("stats_this_week"), weekStats)}
        ${renderPeriodCard(t("stats_this_month"), monthStats)}
        ${renderPeriodCard(t("stats_this_year"), yearStats)}
      </div>
    </section>
  `;

  // Comparison
  html += `
    <section class="card stat-card" aria-label="Last 7 days vs prior 7 days">
      <h2 class="section-title">${t("stats_comparison_title")}</h2>
      <div class="comparison-grid">
        <div class="comparison-col">
          <span class="comparison-label">${t("stats_last7")}</span>
          <span class="comparison-value">${comparison.last7Count} ${t("stats_tereas_sub")}</span>
          <span class="comparison-avg">${comparison.last7Avg !== null ? t("stats_avg_day", { avg: comparison.last7Avg.toFixed(1) }) : t("stats_no_data")}</span>
          <span class="comparison-logged">${t("stats_comparison_logged", { count: comparison.last7Logged })}</span>
        </div>
        <div class="comparison-sep" aria-hidden="true">${t("stats_vs")}</div>
        <div class="comparison-col">
          <span class="comparison-label">${t("stats_prior7")}</span>
          <span class="comparison-value">${comparison.prior7Count} ${t("stats_tereas_sub")}</span>
          <span class="comparison-avg">${comparison.prior7Avg !== null ? t("stats_avg_day", { avg: comparison.prior7Avg.toFixed(1) }) : t("stats_no_data")}</span>
          <span class="comparison-logged">${t("stats_comparison_logged", { count: comparison.prior7Logged })}</span>
        </div>
      </div>
      ${renderComparisonDelta(comparison)}
    </section>
  `;

  // Chart
  html += `
    <section class="card stat-card" aria-label="Bar chart">
      <h2 class="section-title">${t("stats_chart_title")}</h2>
      <div class="chart-range-btns" role="group" aria-label="Chart range">
        <button class="btn btn-sm ${chartRange === "7d" ? "btn-primary" : "btn-secondary"}" data-range="7d">${t("stats_chart_7d")}</button>
        <button class="btn btn-sm ${chartRange === "30d" ? "btn-primary" : "btn-secondary"}" data-range="30d">${t("stats_chart_30d")}</button>
        <button class="btn btn-sm ${chartRange === "12mo" ? "btn-primary" : "btn-secondary"}" data-range="12mo">${t("stats_chart_12mo")}</button>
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
 * @param {string} label - Display title (already translated)
 * @param {{count: number, moneyEuros: number, loggedDays: number}} stats
 * @returns {string}
 */
function renderPeriodCard(label, stats) {
  return `
    <div class="period-card">
      <span class="period-label">${label}</span>
      <span class="period-value">${stats.count}</span>
      <span class="period-sub">${t("stats_tereas_sub")}</span>
      <span class="period-money">${formatMoney(stats.moneyEuros)}</span>
      <span class="period-logged">${t("stats_days_logged_sub", { count: stats.loggedDays })}</span>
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
    return `<p class="comparison-delta neutral">${t("stats_delta_neutral")}</p>`;
  }
  const pct = Math.abs((diff / cmp.prior7Avg) * 100).toFixed(0);
  const dir = diff > 0 ? "up" : "down";
  const sign = diff > 0 ? "+" : "−";
  const key = diff > 0 ? "stats_delta_up" : "stats_delta_down";
  return `<p class="comparison-delta ${dir}">${t(key, { sign, diff: Math.abs(diff).toFixed(1), pct })}</p>`;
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
      <button class="proj-toggle-btn ${projectionMode === "30d" ? "active" : ""}" data-proj-mode="30d">${t("proj_toggle_30d")}</button>
      <button class="proj-toggle-btn ${projectionMode === "alltime" ? "active" : ""}" data-proj-mode="alltime">${t("proj_toggle_alltime")}</button>
    </div>
  `;

  if (!proj.eligible) {
    let noteText;
    if (projectionMode === "30d") {
      noteText = proj.neededMore === 1
        ? t("proj_need_more_one", { logged: proj.loggedInWindow })
        : t("proj_need_more_other", { count: proj.neededMore, logged: proj.loggedInWindow });
    } else {
      noteText = t("proj_no_data");
    }
    return `
      <section class="card stat-card" aria-label="Projections">
        <h2 class="section-title">${t("proj_title")}</h2>
        ${toggleHtml}
        <p class="projection-note">${noteText}</p>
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

  const basis = projectionMode === "30d"
    ? t("proj_basis_30d", { avg: proj.avgPerDay.toFixed(1) })
    : t("proj_basis_alltime", { avg: proj.avgPerDay.toFixed(1) });

  return `
    <section class="card stat-card" aria-label="Projections">
      <h2 class="section-title">${t("proj_title")}</h2>
      ${toggleHtml}
      <p class="projection-note">${t("proj_estimate_note", { basis })}</p>
      <div class="table-wrap">
        <table class="proj-table" aria-label="Projections table">
          <thead>
            <tr>
              <th scope="col">${t("proj_col_period")}</th>
              <th scope="col">${t("proj_col_tereas")}</th>
              <th scope="col">${t("proj_col_packs")}</th>
              <th scope="col">${t("proj_col_cost")}</th>
            </tr>
          </thead>
          <tbody>
            ${projRow(t("proj_30d"), proj.proj30d)}
            ${projRow(t("proj_1y"), proj.proj1y)}
            ${projRow(t("proj_5y"), proj.proj5y)}
            ${projRow(t("proj_10y"), proj.proj10y)}
            ${projRow(t("proj_20y"), proj.proj20y)}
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
    return `<p class="empty-state">${t("stats_chart_empty")}</p>`;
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

    const barAriaLabel = d.isMissing
      ? t("stats_chart_bar_missing", { label: d.label })
      : t("stats_chart_bar_value", { label: d.label, value: d.value });

    barsHtml += `
      <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}"
        width="${barW.toFixed(1)}" height="${barH.toFixed(1)}"
        fill="${fill}" opacity="${opacity}" rx="2"
        aria-label="${escHtml(barAriaLabel)}" />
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
      ${t("stats_chart_faded")}
    </text>
  `;

  return `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t("stats_chart_aria")}"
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
        <h2 class="section-title">${t("journal_title")}</h2>
        <p class="settings-note">${t("journal_note")}</p>

        <div class="form-group">
          <label for="journal-date" class="form-label">${t("journal_date_label")}</label>
          <input type="date" id="journal-date" class="form-input"
            value="${today}" max="${today}" />
        </div>

        <div class="form-group">
          <label for="journal-text" class="form-label">${t("journal_text_label")}</label>
          <textarea id="journal-text" class="form-input journal-textarea"
            rows="4" placeholder="${t("journal_placeholder")}">${escHtml(journal[today] || "")}</textarea>
        </div>

        <button class="btn btn-primary" id="journal-save-btn">${t("journal_save")}</button>
        <div id="journal-error" class="form-error hidden" role="alert"></div>
      </section>

      <section class="card journal-card">
        <h2 class="section-title">${t("journal_past_title")}</h2>
        ${sortedKeys.length === 0
          ? `<p class="empty-state">${t("journal_empty")}</p>`
          : `<ul class="journal-list">
              ${sortedKeys.map(k => `
                <li class="journal-item">
                  <div class="journal-item-header">
                    <span class="journal-item-date">${formatDate(k)}</span>
                    <button class="btn btn-sm btn-danger journal-delete-btn" data-date="${k}" aria-label="${t("history_delete")} ${formatDate(k)}">${t("history_delete")}</button>
                  </div>
                  <p class="journal-item-text">${escHtml(journal[k])}</p>
                </li>`).join("")}
            </ul>`}
      </section>

      <section class="card journal-card">
        <h2 class="section-title">${t("triggers_title")}</h2>
        <p class="settings-note">${t("triggers_note")}</p>

        <div class="trigger-add-row">
          <input type="text" id="trigger-input" class="form-input" placeholder="${t("triggers_placeholder")}" maxlength="120" />
          <button class="btn btn-primary" id="trigger-add-btn">${t("triggers_add")}</button>
        </div>
        <div id="trigger-error" class="form-error hidden" role="alert"></div>

        ${triggers.length === 0
          ? `<p class="empty-state" style="margin-top:var(--space-md)">${t("triggers_empty")}</p>`
          : `<ul class="trigger-list">
              ${triggers.map((trig, i) => `
                <li class="trigger-item">
                  <span class="trigger-text">${escHtml(trig)}</span>
                  <button class="btn btn-sm btn-danger trigger-delete-btn" data-index="${i}" aria-label="${t("triggers_delete_aria")}">✕</button>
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
      showToast(t("journal_saved"), "success");
      renderJournal();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
    }
  });

  // Delete journal entry
  container.querySelectorAll(".journal-delete-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!confirm(t("journal_delete_confirm", { date: formatDate(btn.dataset.date) }))) return;
      try {
        await deleteJournalEntry(btn.dataset.date);
        appData = await loadData();
        showToast(t("journal_deleted"), "info");
        renderJournal();
      } catch (err) {
        showToast(t("error_prefix", { message: err.message }), "error");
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
        showToast(t("error_prefix", { message: err.message }), "error");
      }
    });
  });
}

// ── Settings ──────────────────────────────────────────────────────────────────

/**
 * Renders the settings panel (pack price/size, appearance, language,
 * export/import, demo data) into #settings-content and wires up all handlers.
 */
function renderSettings() {
  const container = document.getElementById("settings-content");
  if (!container) return;

  const s = appData.settings;
  const priceEuros = (s.packPriceCents / 100).toFixed(2);
  const currentLang = getLanguage();

  container.innerHTML = `
    <div class="settings-wrap">
      <section class="card settings-card">
        <h2 class="section-title">${t("settings_pack_title")}</h2>
        <p class="settings-note">${t("settings_pack_note")}</p>

        <div class="form-group">
          <label for="pack-price" class="form-label">${t("settings_price_label")}</label>
          <input type="number" id="pack-price" class="form-input"
            min="0.01" step="0.01" value="${priceEuros}"
            aria-describedby="pack-price-hint" />
          <span id="pack-price-hint" class="form-hint">${t("settings_price_hint")}</span>
        </div>

        <div class="form-group">
          <label for="pack-size" class="form-label">${t("settings_size_label")}</label>
          <input type="number" id="pack-size" class="form-input"
            min="1" max="100" step="1" value="${s.packSize}"
            aria-describedby="pack-size-hint" />
          <span id="pack-size-hint" class="form-hint">${t("settings_size_hint")}</span>
        </div>

        <button class="btn btn-primary" id="save-settings-btn">${t("settings_save")}</button>
        <div id="settings-error" class="form-error hidden" role="alert"></div>
        <div id="settings-success" class="form-success hidden" role="status"></div>
      </section>

      <section class="card settings-card">
        <h2 class="section-title">${t("settings_appearance_title")}</h2>
        <p class="settings-note">${t("settings_appearance_note")}</p>
        <div class="theme-picker" role="radiogroup" aria-label="${t("settings_appearance_title")}">
          <label class="theme-option ${(s.theme || "pink") === "pink" ? "active" : ""}">
            <input type="radio" name="theme" value="pink" class="sr-only" ${(s.theme || "pink") === "pink" ? "checked" : ""} />
            <span class="theme-swatch theme-swatch-pink"></span>
            <span class="theme-label">${t("settings_theme_pink")}</span>
          </label>
          <label class="theme-option ${(s.theme || "pink") === "green" ? "active" : ""}">
            <input type="radio" name="theme" value="green" class="sr-only" ${(s.theme || "pink") === "green" ? "checked" : ""} />
            <span class="theme-swatch theme-swatch-green"></span>
            <span class="theme-label">${t("settings_theme_green")}</span>
          </label>
        </div>
      </section>

      <section class="card settings-card">
        <h2 class="section-title">${t("settings_language_title")}</h2>
        <div class="theme-picker" role="radiogroup" aria-label="${t("settings_language_title")}">
          <label class="theme-option ${currentLang === "en" ? "active" : ""}">
            <input type="radio" name="language" value="en" class="sr-only" ${currentLang === "en" ? "checked" : ""} />
            <span class="theme-swatch lang-swatch">🇬🇧</span>
            <span class="theme-label">${t("settings_language_en")}</span>
          </label>
          <label class="theme-option ${currentLang === "es" ? "active" : ""}">
            <input type="radio" name="language" value="es" class="sr-only" ${currentLang === "es" ? "checked" : ""} />
            <span class="theme-swatch lang-swatch">🇪🇸</span>
            <span class="theme-label">${t("settings_language_es")}</span>
          </label>
        </div>
      </section>

      <section class="card settings-card">
        <h2 class="section-title">${t("settings_data_title")}</h2>

        <div class="data-actions">
          <button class="btn btn-secondary" id="export-btn">${t("settings_export")}</button>
          <label class="btn btn-secondary" for="import-file" style="cursor:pointer;">${t("settings_import")}</label>
          <input type="file" id="import-file" accept=".json,application/json" class="sr-only" aria-label="${t("settings_import")}" />
        </div>
        <div id="import-status" class="form-hint" role="status"></div>

        <hr class="settings-divider" />
        <h3 class="settings-sub-title">${t("settings_demo_title")}</h3>
        <p class="settings-note">${t("settings_demo_note")}</p>
        <button class="btn btn-ghost" id="demo-btn">${t("settings_demo_btn")}</button>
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
        const inp = opt.querySelector("input[name='theme']");
        if (inp) opt.classList.toggle("active", inp.value === radio.value);
      });
    });
  });

  // Language picker — rebuild shell and re-render on change
  container.querySelectorAll("input[name='language']").forEach(radio => {
    radio.addEventListener("change", async () => {
      if (!radio.checked) return;
      await saveLanguage(radio.value);
      appData = await loadData();
      setLanguage(radio.value);
      buildShell();
      renderAll();
      switchTab("settings");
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
      errEl.textContent = t("settings_error_price");
      errEl.classList.remove("hidden");
      return;
    }
    if (isNaN(sizeVal) || sizeVal < 1 || sizeVal > 100) {
      errEl.textContent = t("settings_error_size");
      errEl.classList.remove("hidden");
      return;
    }

    try {
      await saveSettings({
        packPriceCents: Math.round(priceVal * 100),
        packSize: sizeVal,
      });
      appData = await loadData();
      successEl.textContent = t("settings_saved");
      successEl.classList.remove("hidden");
      renderAll();
    } catch (err) {
      errEl.textContent = t("error_prefix", { message: err.message });
      errEl.classList.remove("hidden");
    }
  });

  // Export
  document.getElementById("export-btn").addEventListener("click", async () => {
    try {
      await exportToJSON();
      showToast(t("settings_export_ok"), "success");
      // Hide reminder
      document.getElementById("export-reminder")?.classList.add("hidden");
    } catch (err) {
      showToast(t("settings_export_fail", { error: err.message }), "error");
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
      statusEl.textContent = t("settings_import_ok", {
        added: result.added,
        merged: result.merged,
        skipped: result.skipped,
      });
      renderAll();
      showToast(
        t("settings_import_toast", { count: result.added + result.merged }),
        "success"
      );
    } catch (err) {
      statusEl.textContent = t("settings_import_fail", { error: err.message });
      showToast(t("settings_import_fail", { error: err.message }), "error");
    }
    // Reset input
    e.target.value = "";
  });

  // Demo data
  document.getElementById("demo-btn").addEventListener("click", async () => {
    if (Object.keys(appData.days).length > 0) {
      showToast(t("settings_demo_exists"), "error");
      return;
    }
    try {
      await seedDemoData();
      appData = await loadData();
      renderAll();
      showToast(t("settings_demo_ok"), "success");
    } catch (err) {
      showToast(t("settings_demo_fail", { error: err.message }), "error");
    }
  });
}

/** Conflict resolver for import — uses confirm dialog */
async function conflictResolverUI(dateStr, existing, incoming) {
  const msg = t("import_conflict", {
    date: formatDate(dateStr),
    existing: existing.count,
    incoming: incoming.count,
  });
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
 * Uses the current language to pick the right locale.
 * @param {string} str
 * @returns {string}
 */
function formatDate(str) {
  const d = parseDateStr(str);
  const locale = getLanguage() === "es" ? "es-ES" : "en-GB";
  return d.toLocaleDateString(locale, {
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
