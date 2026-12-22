/**
 * stats.js — Pure functions for statistics and projections.
 * No side effects, no localStorage access.
 */

// ── Date utilities ────────────────────────────────────────────────────────────

/**
 * Returns "YYYY-MM-DD" for a local Date object.
 * @param {Date} date
 * @returns {string}
 */
export function getLocalDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Returns today's date string, or yesterday's if the local time is before 05:00.
 * This prevents "midnight loggers" from accidentally logging against the new day.
 * @returns {string} "YYYY-MM-DD"
 */
export function getDefaultDate() {
  const now = new Date();
  if (now.getHours() < 5) {
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    return getLocalDateStr(yesterday);
  }
  return getLocalDateStr(now);
}

/**
 * Parses a "YYYY-MM-DD" string into a local-midnight Date object.
 * @param {string} str
 * @returns {Date}
 */
export function parseDateStr(str) {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Returns "YYYY-MM-DD" for today (using local time).
 * @returns {string}
 */
export function todayStr() {
  return getLocalDateStr(new Date());
}

/**
 * Returns the zero-terea streak: the number of consecutive completed days
 * (yesterday and earlier) where count === 0. Today never counts.
 * A missing (unlogged) day or a day with count > 0 ends the streak.
 * @param {object} days - The days map from storage.
 * @returns {number}
 */
export function getZeroStreak(days) {
  const cursor = new Date();
  cursor.setDate(cursor.getDate() - 1); // start from yesterday
  let streak = 0;
  while (true) {
    const key = getLocalDateStr(cursor);
    const entry = days[key];
    if (!entry) break;
    if (entry.count > 0) break;
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Returns a new "YYYY-MM-DD" string that is `n` calendar days after `dateStr`.
 * @param {string} dateStr
 * @param {number} n
 * @returns {string}
 */
function addDays(dateStr, n) {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + n);
  return getLocalDateStr(d);
}

/**
 * Returns an array of all "YYYY-MM-DD" strings in [startStr, endStr] inclusive.
 * @param {string} startStr
 * @param {string} endStr
 * @returns {string[]}
 */
function dateRange(startStr, endStr) {
  const result = [];
  let cur = startStr;
  while (cur <= endStr) {
    result.push(cur);
    cur = addDays(cur, 1);
  }
  return result;
}

// ── Missing days ──────────────────────────────────────────────────────────────

/**
 * Returns an array of "YYYY-MM-DD" strings that have no entry,
 * spanning from the first logged day up to and including today.
 * @param {object} days - The days map from storage.
 * @returns {string[]}
 */
export function getMissingDays(days) {
  const keys = Object.keys(days).sort();
  if (keys.length === 0) return [];
  const first = keys[0];
  const today = todayStr();
  const all = dateRange(first, today);
  return all.filter((d) => !days[d]);
}

// ── Period stats ──────────────────────────────────────────────────────────────

/**
 * Calculates terea count and spending totals for the current week, month, or year.
 * "Week" is Monday-based; all periods end at today.
 * @param {object} days - The days map from storage.
 * @param {'week'|'month'|'year'} period
 * @returns {{ count: number, moneyEuros: number, loggedDays: number, missingDays: number, start: string, end: string }}
 */
export function getPeriodStats(days, period) {
  const now = new Date();
  let start, end;

  if (period === "week") {
    // Monday of current week
    const dow = now.getDay(); // 0=Sun
    const daysFromMon = (dow + 6) % 7;
    start = new Date(now);
    start.setDate(now.getDate() - daysFromMon);
    start.setHours(0, 0, 0, 0);
    end = now;
  } else if (period === "month") {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    end = now;
  } else if (period === "year") {
    start = new Date(now.getFullYear(), 0, 1);
    end = now;
  }

  const startStr = getLocalDateStr(start);
  const endStr = getLocalDateStr(end);
  const range = dateRange(startStr, endStr);

  let count = 0;
  let moneyEuroCents = 0;
  let loggedDays = 0;
  let missingDays = 0;

  for (const d of range) {
    if (days[d]) {
      count += days[d].count;
      moneyEuroCents += (days[d].count * days[d].packPriceCents) / days[d].packSize;
      loggedDays++;
    } else {
      missingDays++;
    }
  }

  return {
    count,
    moneyEuros: moneyEuroCents / 100,
    loggedDays,
    missingDays,
    start: startStr,
    end: endStr,
  };
}

// ── All-time stats ────────────────────────────────────────────────────────────

/**
 * Computes aggregate statistics across all logged days.
 * @param {object} days - The days map from storage.
 * @returns {{
 *   totalCount: number,
 *   totalMoneyEuros: number,
 *   loggedDays: number,
 *   missingDays: number,
 *   averagePerLoggedDay: number|null,
 *   highestDay: {date: string, count: number}|null,
 *   lowestDay: {date: string, count: number}|null
 * }}
 */
export function getAllTimeStats(days) {
  const keys = Object.keys(days).sort();
  if (keys.length === 0) {
    return {
      totalCount: 0,
      totalMoneyEuros: 0,
      loggedDays: 0,
      missingDays: 0,
      averagePerLoggedDay: null,
      highestDay: null,
      lowestDay: null,
    };
  }

  let totalCount = 0;
  let totalMoneyCents = 0;
  let highestDay = null;
  let lowestDay = null;

  for (const key of keys) {
    const entry = days[key];
    totalCount += entry.count;
    totalMoneyCents += (entry.count * entry.packPriceCents) / entry.packSize;
    if (highestDay === null || entry.count > highestDay.count) {
      highestDay = { date: key, count: entry.count };
    }
    if (lowestDay === null || entry.count < lowestDay.count) {
      lowestDay = { date: key, count: entry.count };
    }
  }

  const missing = getMissingDays(days).length;

  return {
    totalCount,
    totalMoneyEuros: totalMoneyCents / 100,
    loggedDays: keys.length,
    missingDays: missing,
    averagePerLoggedDay: keys.length > 0 ? totalCount / keys.length : null,
    highestDay,
    lowestDay,
  };
}

// ── Comparison ────────────────────────────────────────────────────────────────

/**
 * Compares the last 7 days against the prior 7 days.
 * Averages are per logged day within each 7-day window.
 * @param {object} days - The days map from storage.
 * @returns {{
 *   last7Avg: number|null, prior7Avg: number|null,
 *   last7Count: number, prior7Count: number,
 *   last7Logged: number, prior7Logged: number
 * }}
 */
export function getComparison(days) {
  const today = getLocalDateStr(new Date());

  /**
   * Sums counts for the `windowDays`-day period ending on `endStr` (inclusive).
   * @param {string} endStr - "YYYY-MM-DD"
   * @param {number} windowDays
   * @returns {{ avg: number|null, count: number, logged: number }}
   */
  function windowAvg(endStr, windowDays) {
    const end = parseDateStr(endStr);
    const start = new Date(end);
    start.setDate(end.getDate() - windowDays + 1);
    const startStr = getLocalDateStr(start);
    const range = dateRange(startStr, endStr);
    let count = 0;
    let logged = 0;
    for (const d of range) {
      if (days[d]) {
        count += days[d].count;
        logged++;
      }
    }
    return { avg: logged > 0 ? count / logged : null, count, logged };
  }

  const last7End = today;
  const last7StartDate = parseDateStr(today);
  last7StartDate.setDate(last7StartDate.getDate() - 6);
  const prior7End = getLocalDateStr(new Date(last7StartDate.getTime() - 86400000));

  const last7 = windowAvg(last7End, 7);
  const prior7 = windowAvg(prior7End, 7);

  return {
    last7Avg: last7.avg,
    prior7Avg: prior7.avg,
    last7Count: last7.count,
    prior7Count: prior7.count,
    last7Logged: last7.logged,
    prior7Logged: prior7.logged,
  };
}

// ── Chart data ────────────────────────────────────────────────────────────────

/**
 * Builds chart-ready data points for the given time range.
 * For "7d"/"30d" each point is one calendar day; for "12mo" each point is one month.
 * @param {object} days - The days map from storage.
 * @param {'7d'|'30d'|'12mo'} range
 * @returns {Array<{label: string, value: number|null, isMissing: boolean, dateStr?: string, loggedDays?: number}>}
 */
export function getChartData(days, range) {
  const today = getLocalDateStr(new Date());

  if (range === "7d" || range === "30d") {
    const n = range === "7d" ? 7 : 30;
    const result = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = parseDateStr(today);
      d.setDate(d.getDate() - i);
      const str = getLocalDateStr(d);
      const entry = days[str];
      const label = range === "7d"
        ? d.toLocaleDateString(undefined, { weekday: "short" })
        : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
      result.push({
        label,
        dateStr: str,
        value: entry ? entry.count : null,
        isMissing: !entry,
      });
    }
    return result;
  }

  if (range === "12mo") {
    const result = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const y = now.getFullYear();
      const m = now.getMonth() - i;
      const date = new Date(y, m, 1);
      const year = date.getFullYear();
      const month = date.getMonth();
      const label = date.toLocaleDateString(undefined, { month: "short", year: "2-digit" });

      // Sum all days in that calendar month
      let count = 0;
      let logged = 0;
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      for (let day = 1; day <= daysInMonth; day++) {
        const str = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        if (days[str]) {
          count += days[str].count;
          logged++;
        }
      }
      result.push({
        label,
        value: logged > 0 ? count : null,
        isMissing: logged === 0,
        loggedDays: logged,
      });
    }
    return result;
  }

  return [];
}

// ── Projections ───────────────────────────────────────────────────────────────

/**
 * Calculates consumption and cost projections based on the user's average daily count.
 * In "30d" mode the average is computed over the last 30 calendar days; in "alltime"
 * it uses every logged day. Requires at least 7 logged days to be eligible.
 * @param {object} days - The days map from storage.
 * @param {{packPriceCents: number, packSize: number}} settings
 * @param {'30d'|'alltime'} [mode="30d"]
 * @returns {{
 *   eligible: boolean,
 *   loggedInWindow: number,
 *   neededMore: number,
 *   avgPerDay: number|null,
 *   proj30d: {cigarettes: number, packs: number, moneyEuros: number}|null,
 *   proj1y:  {cigarettes: number, packs: number, moneyEuros: number}|null,
 *   proj5y:  {cigarettes: number, packs: number, moneyEuros: number}|null,
 *   proj10y: {cigarettes: number, packs: number, moneyEuros: number}|null,
 *   proj20y: {cigarettes: number, packs: number, moneyEuros: number}|null
 * }}
 */
export function getProjection(days, settings, mode = "30d") {
  const today = getLocalDateStr(new Date());

  // ── 30-day window stats (always computed for eligibility display) ──
  const windowStart = parseDateStr(today);
  windowStart.setDate(windowStart.getDate() - 29);
  const windowStartStr = getLocalDateStr(windowStart);

  const range = dateRange(windowStartStr, today);
  let windowCount = 0;
  let windowLogged = 0;
  for (const d of range) {
    if (days[d]) {
      windowCount += days[d].count;
      windowLogged++;
    }
  }

  const REQUIRED = 7;

  if (mode === "alltime") {
    const allKeys = Object.keys(days);
    const totalCount = allKeys.reduce((s, k) => s + days[k].count, 0);
    const loggedDays = allKeys.length;
    const eligible = loggedDays >= REQUIRED;
    const avgPerDay = eligible ? totalCount / loggedDays : null;

    /**
     * Projects cigarette, pack, and cost totals for `numDays` future days.
     * Returns null if there are insufficient logged days to build a projection.
     * @param {number} numDays
     * @returns {{cigarettes: number, packs: number, moneyEuros: number}|null}
     */
    function calcProj(numDays) {
      if (!eligible) return null;
      const cigarettes = Math.round(avgPerDay * numDays);
      const packs = cigarettes / settings.packSize;
      const moneyEuros = (cigarettes * settings.packPriceCents) / settings.packSize / 100;
      return { cigarettes, packs, moneyEuros };
    }

    return {
      eligible,
      loggedInWindow: loggedDays,
      neededMore: eligible ? 0 : REQUIRED - loggedDays,
      avgPerDay,
      proj30d: calcProj(30),
      proj1y: calcProj(365),
      proj5y: calcProj(365 * 5),
      proj10y: calcProj(365 * 10),
      proj20y: calcProj(365 * 20),
    };
  }

  // ── Default: last 30 days ──
  const eligible = windowLogged >= REQUIRED;
  const avgPerDay = eligible ? windowCount / windowLogged : null;

  /**
   * Projects cigarette, pack, and cost totals for `numDays` future days.
   * Returns null if there are insufficient logged days to build a projection.
   * @param {number} numDays
   * @returns {{cigarettes: number, packs: number, moneyEuros: number}|null}
   */
  function calcProj(numDays) {
    if (!eligible) return null;
    const cigarettes = Math.round(avgPerDay * numDays);
    const packs = cigarettes / settings.packSize;
    const moneyEuros = (cigarettes * settings.packPriceCents) / settings.packSize / 100;
    return { cigarettes, packs, moneyEuros };
  }

  return {
    eligible,
    loggedInWindow: windowLogged,
    neededMore: eligible ? 0 : REQUIRED - windowLogged,
    avgPerDay,
    proj30d: calcProj(30),
    proj1y: calcProj(365),
    proj5y: calcProj(365 * 5),
    proj10y: calcProj(365 * 10),
    proj20y: calcProj(365 * 20),
  };
}
