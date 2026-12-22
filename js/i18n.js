/**
 * i18n.js — Minimal translation helper.
 * Call setLanguage() once at startup, then use t(key) everywhere.
 */

let currentLang = "en";

const strings = {
  en: {
    // Tabs
    tab_home: "Home",
    tab_history: "History",
    tab_journal: "Journal",
    tab_settings: "Settings",

    // Header / banners
    update_available: "Update available",
    update_reload: "Reload",
    export_reminder: "No export in 30+ days — consider backing up your data.",
    export_reminder_dismiss: "Dismiss",

    // Entry screen
    entry_title: "How many today?",
    entry_date_label: "Date",
    entry_date_hint: "No future dates allowed",
    entry_count_aria: "Number of tereas smoked",
    entry_dec_aria: "Decrease count",
    entry_inc_aria: "Increase count",
    entry_existing_note: "Already saved: <strong>{{count}}</strong> for this date. Saving will replace it.",
    entry_save: "Save",
    entry_saving: "Saving…",
    entry_saved: "Saved!",
    entry_error_future: "Date cannot be in the future.",
    entry_error_count: "Please enter a whole number between 0 and 200.",

    // Streak
    streak_days_one: "1 day",
    streak_days_other: "{{count}} days",
    streak_label: "with no tereas",

    // History
    history_missing_one: "1 day without an entry",
    history_missing_other: "{{count}} days without an entry",
    history_missing_since: "since your first log.",
    history_show_missing: "Show missing dates",
    history_log_this_day: "Log this day",
    history_empty: "No entries yet. Log your first day above.",
    history_terea_one: "{{count}} terea",
    history_terea_other: "{{count}} tereas",
    history_edit: "Edit",
    history_delete: "Delete",
    history_delete_confirm: "Delete entry for {{date}}?",
    history_deleted: "Entry deleted.",

    // Analytics — all-time
    stats_alltime_title: "All Time",
    stats_total_tereas: "Total tereas",
    stats_total_spent: "Total spent",
    stats_days_logged: "Days logged",
    stats_days_missing: "Days missing",
    stats_avg_per_day: "Avg per logged day",
    stats_highest: "Highest ({{date}})",
    stats_lowest: "Lowest ({{date}})",

    // Analytics — periods
    stats_periods_title: "Periods",
    stats_this_week: "This Week",
    stats_this_month: "This Month",
    stats_this_year: "This Year",
    stats_period_sub: "tereas",
    stats_tereas_sub: "tereas",
    stats_days_logged_sub: "{{count}} days logged",

    // Analytics — comparison
    stats_comparison_title: "Last 7 vs Prior 7 Days",
    stats_last7: "Last 7 days",
    stats_prior7: "Prior 7 days",
    stats_avg_day: "{{avg}} avg/day",
    stats_no_data: "No data",
    stats_vs: "vs",
    stats_comparison_logged: "{{count}} days logged",
    stats_delta_neutral: "About the same as the prior period.",
    stats_delta_up: "{{sign}}{{diff}}/day compared to prior period ({{sign}}{{pct}}%).",
    stats_delta_down: "{{sign}}{{diff}}/day compared to prior period ({{sign}}{{pct}}%).",

    // Analytics — chart
    stats_chart_title: "Chart",
    stats_chart_7d: "7 Days",
    stats_chart_30d: "30 Days",
    stats_chart_12mo: "12 Months",
    stats_chart_faded: "Faded = no entry recorded",
    stats_chart_empty: "No data to chart.",
    stats_chart_aria: "Bar chart of tereas",
    stats_chart_bar_missing: "{{label}}: no entry",
    stats_chart_bar_value: "{{label}}: {{value}}",

    // Analytics — projections
    proj_title: "If Things Keep Going",
    proj_toggle_30d: "Last 30 days",
    proj_toggle_alltime: "All time",
    proj_need_more_one: "Need 1 more logged day in the last 30 days to show projections. Currently {{logged}} of 7 required.",
    proj_need_more_other: "Need {{count}} more logged days in the last 30 days to show projections. Currently {{logged}} of 7 required.",
    proj_no_data: "No data logged yet.",
    proj_basis_30d: "{{avg}} tereas/day average over last 30 days",
    proj_basis_alltime: "{{avg}} tereas/day average over all logged days",
    proj_estimate_note: "Estimates based on {{basis}}. These are estimates only.",
    proj_col_period: "Period",
    proj_col_tereas: "Tereas",
    proj_col_packs: "Packs",
    proj_col_cost: "Cost",
    proj_30d: "Next 30 days",
    proj_1y: "Next year",
    proj_5y: "Next 5 years",
    proj_10y: "Next 10 years",
    proj_20y: "Next 20 years",

    // Journal
    journal_title: "Daily Journal",
    journal_note: "Write a note for any day. Saving an empty entry removes it.",
    journal_date_label: "Date",
    journal_text_label: "Entry",
    journal_placeholder: "How has your quitting journey been?",
    journal_save: "Save entry",
    journal_past_title: "Past entries",
    journal_empty: "No journal entries yet.",
    journal_delete_confirm: "Delete journal entry for {{date}}?",
    journal_saved: "Entry saved.",
    journal_deleted: "Entry deleted.",
    triggers_title: "Triggers",
    triggers_note: "Things that make you want to smoke a terea.",
    triggers_placeholder: "e.g. After coffee",
    triggers_add: "Add",
    triggers_empty: "No triggers added yet.",
    triggers_delete_aria: "Delete trigger",

    // Settings
    settings_pack_title: "Pack Settings",
    settings_pack_note: "New prices apply only to future saves. Editing an old day keeps its original price.",
    settings_price_label: "Pack price (€)",
    settings_price_hint: "Price per pack in euros",
    settings_size_label: "Cigarettes per pack",
    settings_size_hint: "Usually 20",
    settings_save: "Save Settings",
    settings_saved: "Settings saved.",
    settings_error_price: "Please enter a valid pack price greater than 0.",
    settings_error_size: "Pack size must be between 1 and 100.",
    settings_appearance_title: "Appearance",
    settings_appearance_note: "Choose the app colour theme.",
    settings_theme_pink: "Pink",
    settings_theme_green: "Green",
    settings_language_title: "Language",
    settings_language_en: "English",
    settings_language_es: "Español",
    settings_data_title: "Data",
    settings_export: "Export to JSON",
    settings_import: "Import from JSON",
    settings_export_ok: "Export downloaded.",
    settings_export_fail: "Export failed: {{error}}",
    settings_import_ok: "Import complete: {{added}} added, {{merged}} replaced, {{skipped}} skipped.",
    settings_import_toast: "Import complete: {{count}} days imported.",
    settings_import_fail: "Import failed: {{error}}",
    settings_demo_title: "Demo",
    settings_demo_note: "Loads 90 days of sample data so you can preview all stats. Only works when no data has been saved yet.",
    settings_demo_btn: "Load demo data",
    settings_demo_ok: "Demo data loaded.",
    settings_demo_exists: "Demo data only loads when no data has been saved yet.",
    settings_demo_fail: "Failed to load demo data: {{error}}",

    // Import conflict dialog
    import_conflict: "Conflict for {{date}}:\n  Existing: {{existing}} tereas\n  Incoming: {{incoming}} tereas\n\nClick OK to keep incoming, Cancel to keep existing.",

    // Global error
    error_title: "Data Error",
    error_body: "Your saved data has not been changed. Please export a backup before proceeding.",

    // Misc
    error_prefix: "Error: {{message}}",
  },
  es: {
    // Tabs
    tab_home: "Inicio",
    tab_history: "Historial",
    tab_journal: "Diario",
    tab_settings: "Ajustes",

    // Header / banners
    update_available: "Actualización disponible",
    update_reload: "Recargar",
    export_reminder: "Sin exportar en 30+ días — considera hacer una copia de seguridad.",
    export_reminder_dismiss: "Descartar",

    // Entry screen
    entry_title: "¿Cuántas hoy?",
    entry_date_label: "Fecha",
    entry_date_hint: "No se permiten fechas futuras",
    entry_count_aria: "Número de tereas fumadas",
    entry_dec_aria: "Disminuir cantidad",
    entry_inc_aria: "Aumentar cantidad",
    entry_existing_note: "Ya guardado: <strong>{{count}}</strong> para esta fecha. Guardar lo reemplazará.",
    entry_save: "Guardar",
    entry_saving: "Guardando…",
    entry_saved: "¡Guardado!",
    entry_error_future: "La fecha no puede ser futura.",
    entry_error_count: "Introduce un número entero entre 0 y 200.",

    // Streak
    streak_days_one: "1 día",
    streak_days_other: "{{count}} días",
    streak_label: "sin tereas",

    // History
    history_missing_one: "1 día sin registro",
    history_missing_other: "{{count}} días sin registro",
    history_missing_since: "desde tu primer registro.",
    history_show_missing: "Mostrar fechas sin registro",
    history_log_this_day: "Registrar este día",
    history_empty: "Sin entradas. Registra tu primer día arriba.",
    history_terea_one: "{{count}} tera",
    history_terea_other: "{{count}} tereas",
    history_edit: "Editar",
    history_delete: "Eliminar",
    history_delete_confirm: "¿Eliminar entrada del {{date}}?",
    history_deleted: "Entrada eliminada.",

    // Analytics — all-time
    stats_alltime_title: "Totales",
    stats_total_tereas: "Total de tereas",
    stats_total_spent: "Total gastado",
    stats_days_logged: "Días registrados",
    stats_days_missing: "Días sin registro",
    stats_avg_per_day: "Media por día registrado",
    stats_highest: "Máximo ({{date}})",
    stats_lowest: "Mínimo ({{date}})",

    // Analytics — periods
    stats_periods_title: "Períodos",
    stats_this_week: "Esta semana",
    stats_this_month: "Este mes",
    stats_this_year: "Este año",
    stats_tereas_sub: "tereas",
    stats_period_sub: "tereas",
    stats_days_logged_sub: "{{count}} días registrados",

    // Analytics — comparison
    stats_comparison_title: "Últimos 7 vs 7 anteriores",
    stats_last7: "Últimos 7 días",
    stats_prior7: "7 días anteriores",
    stats_avg_day: "{{avg}} media/día",
    stats_no_data: "Sin datos",
    stats_vs: "vs",
    stats_comparison_logged: "{{count}} días registrados",
    stats_delta_neutral: "Aproximadamente igual que el período anterior.",
    stats_delta_up: "{{sign}}{{diff}}/día respecto al período anterior ({{sign}}{{pct}}%).",
    stats_delta_down: "{{sign}}{{diff}}/día respecto al período anterior ({{sign}}{{pct}}%).",

    // Analytics — chart
    stats_chart_title: "Gráfico",
    stats_chart_7d: "7 días",
    stats_chart_30d: "30 días",
    stats_chart_12mo: "12 meses",
    stats_chart_faded: "Atenuado = sin registro",
    stats_chart_empty: "Sin datos para mostrar.",
    stats_chart_aria: "Gráfico de barras de tereas",
    stats_chart_bar_missing: "{{label}}: sin registro",
    stats_chart_bar_value: "{{label}}: {{value}}",

    // Analytics — projections
    proj_title: "Si sigue así",
    proj_toggle_30d: "Últimos 30 días",
    proj_toggle_alltime: "Todos los tiempos",
    proj_need_more_one: "Necesitas 1 día más registrado en los últimos 30 días. Actualmente {{logged}} de 7 requeridos.",
    proj_need_more_other: "Necesitas {{count}} días más registrados en los últimos 30 días. Actualmente {{logged}} de 7 requeridos.",
    proj_no_data: "Aún no hay datos.",
    proj_basis_30d: "media de {{avg}} tereas/día en los últimos 30 días",
    proj_basis_alltime: "media de {{avg}} tereas/día en todos los días registrados",
    proj_estimate_note: "Estimaciones basadas en {{basis}}. Son solo estimaciones.",
    proj_col_period: "Período",
    proj_col_tereas: "Tereas",
    proj_col_packs: "Paquetes",
    proj_col_cost: "Coste",
    proj_30d: "Próximos 30 días",
    proj_1y: "Próximo año",
    proj_5y: "Próximos 5 años",
    proj_10y: "Próximos 10 años",
    proj_20y: "Próximos 20 años",

    // Journal
    journal_title: "Diario diario",
    journal_note: "Escribe una nota para cualquier día. Guardar una entrada vacía la elimina.",
    journal_date_label: "Fecha",
    journal_text_label: "Entrada",
    journal_placeholder: "¿Cómo ha ido tu proceso de dejar de fumar?",
    journal_save: "Guardar entrada",
    journal_past_title: "Entradas anteriores",
    journal_empty: "Sin entradas en el diario.",
    journal_delete_confirm: "¿Eliminar entrada del diario del {{date}}?",
    journal_saved: "Entrada guardada.",
    journal_deleted: "Entrada eliminada.",
    triggers_title: "Desencadenantes",
    triggers_note: "Cosas que te dan ganas de fumar una tera.",
    triggers_placeholder: "p. ej. Después del café",
    triggers_add: "Añadir",
    triggers_empty: "Sin desencadenantes añadidos.",
    triggers_delete_aria: "Eliminar desencadenante",

    // Settings
    settings_pack_title: "Ajustes del paquete",
    settings_pack_note: "Los nuevos precios solo se aplican a los días guardados después del cambio. Editar un día antiguo conserva su precio original.",
    settings_price_label: "Precio del paquete (€)",
    settings_price_hint: "Precio por paquete en euros",
    settings_size_label: "Cigarrillos por paquete",
    settings_size_hint: "Normalmente 20",
    settings_save: "Guardar ajustes",
    settings_saved: "Ajustes guardados.",
    settings_error_price: "Introduce un precio de paquete válido mayor que 0.",
    settings_error_size: "El tamaño del paquete debe estar entre 1 y 100.",
    settings_appearance_title: "Apariencia",
    settings_appearance_note: "Elige el tema de color de la app.",
    settings_theme_pink: "Rosa",
    settings_theme_green: "Verde",
    settings_language_title: "Idioma",
    settings_language_en: "English",
    settings_language_es: "Español",
    settings_data_title: "Datos",
    settings_export: "Exportar a JSON",
    settings_import: "Importar desde JSON",
    settings_export_ok: "Exportación descargada.",
    settings_export_fail: "Error al exportar: {{error}}",
    settings_import_ok: "Importación completa: {{added}} añadidos, {{merged}} reemplazados, {{skipped}} omitidos.",
    settings_import_toast: "Importación completa: {{count}} días importados.",
    settings_import_fail: "Error al importar: {{error}}",
    settings_demo_title: "Demo",
    settings_demo_note: "Carga 90 días de datos de ejemplo para ver todas las estadísticas. Solo funciona si no hay datos guardados.",
    settings_demo_btn: "Cargar datos de ejemplo",
    settings_demo_ok: "Datos de ejemplo cargados.",
    settings_demo_exists: "Los datos de ejemplo solo se cargan cuando no hay datos guardados.",
    settings_demo_fail: "Error al cargar datos de ejemplo: {{error}}",

    // Import conflict dialog
    import_conflict: "Conflicto para {{date}}:\n  Existente: {{existing}} tereas\n  Entrante: {{incoming}} tereas\n\nAcepta para conservar el entrante, Cancela para conservar el existente.",

    // Global error
    error_title: "Error de datos",
    error_body: "Los datos guardados no han sido modificados. Exporta una copia de seguridad antes de continuar.",

    // Misc
    error_prefix: "Error: {{message}}",
  },
};

/**
 * Sets the current language. Falls back to "en" for unknown languages.
 * @param {string} lang
 */
export function setLanguage(lang) {
  currentLang = strings[lang] ? lang : "en";
}

/**
 * Returns the current language string.
 * @returns {string}
 */
export function getLanguage() {
  return currentLang;
}

/**
 * Returns the translated string for `key`, with optional variable interpolation.
 * Falls back to English if key is missing in current lang, then to the key itself.
 * Replaces {{varName}} placeholders with values from the `vars` object.
 * @param {string} key
 * @param {object} [vars]
 * @returns {string}
 */
export function t(key, vars) {
  let str =
    (strings[currentLang] && strings[currentLang][key] !== undefined)
      ? strings[currentLang][key]
      : (strings["en"][key] !== undefined ? strings["en"][key] : key);

  if (vars) {
    str = str.replace(/\{\{(\w+)\}\}/g, (_, name) =>
      vars[name] !== undefined ? vars[name] : `{{${name}}}`
    );
  }

  return str;
}
