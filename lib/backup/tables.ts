/**
 * Every table the nightly backup copies. Kept as an explicit list (the
 * Supabase REST API can't list tables); lib/backup/tables.test.ts fails if
 * a migration adds a table that isn't here or in SKIPPED_TABLES, so a new
 * feature can't silently fall out of the backups.
 */

export const BACKUP_TABLES = [
  "alert_reviews",
  "alert_rules",
  "alerts",
  "alerts_raw",
  "allowed_users",
  "app_settings",
  "auth_mfa",
  "auth_passkeys",
  "auth_passwords",
  "backup_log",
  "books",
  "cash_flows",
  "daily_snapshots",
  "habit_completions",
  "habits",
  "holidays",
  "life_entries",
  "money_goals",
  "money_reminders",
  "mutual_fund_entries",
  "mutual_fund_holdings",
  "mutual_fund_profiles",
  "nps_entries",
  "personal_notes",
  "pf_entries",
  "pf_interest_rates",
  "price_cache",
  "price_history",
  "provider_session",
  "push_sent_log",
  "push_subscriptions",
  "quotes",
  "sector_constituents",
  "sector_map",
  "sector_metrics",
  "sector_snapshots",
  "stock_notes",
  "strategy_tags",
  "symbol_map",
  "trade_executions",
  "trades",
  "us_trading_capital_entries",
  "user_settings",
  "vault_contacts",
  "vault_documents",
  "vault_access_log",
  "vault_items",
  "watchlist_items",
  "weekly_reflections",
  "zerodha_investments",
] as const;

/** Deliberately not backed up, with the reason. */
export const SKIPPED_TABLES: Record<string, string> = {
  auth_sessions: "sign-ins only; restoring old ones would be pointless (everyone just signs in again)",
  book_notes: "dropped in a later migration",
  login_lockouts: "short-lived wrong-password counters; nothing to restore",
};
