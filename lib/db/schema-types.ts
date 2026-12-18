/**
 * Row types mirroring supabase/migrations/0001_init.sql exactly. Both the
 * local dev store and the real Supabase client return these same shapes, so
 * callers never know which backend answered them.
 */

export type Market = "IN" | "US";
export type SignalType = "breakout" | "pullback";
export type Grade = "A" | "B" | "C";
export type Stage = 1 | 2 | 3 | 4;
export type Theme = "dark" | "light";

export interface AppSettings {
  id: 1;
  site_name: string;
  bench_in: string;
  bench_in_sector: string;
  bench_us: string;
  bench_us_sector: string;
  updated_at: string;
}

export interface AlertRawRow {
  id: number;
  received_at: string;
  body: Record<string, unknown>;
  accepted: boolean;
  reason: string | null;
  processed_at: string | null;
}

export interface AlertRow {
  id: string;
  market: Market;
  exchange: string;
  ticker: string;
  signal_type: SignalType;
  grade: Grade;
  week_ending: string; // date, ISO yyyy-mm-dd
  triggered_at: string;
  trigger_price: number;
  open: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
  breakout_level: number | null;
  vol_ratio: number | null;
  mrs: number | null;
  pct_above_ma: number | null;
  overhead_pct: number | null;
  sector: string | null;
  industry: string | null;
  fundamentals: Record<string, unknown> | null;
  ma30w: number | null;
  quality_score: number | null;
  quality_breakdown: Record<string, unknown> | null;
  adjustment_factor: number;
  needs_adjustment_review: boolean;
  raw: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface SectorSnapshotRow {
  id: number;
  market: Market;
  week_ending: string;
  sector: string;
  stage: Stage | null;
  mrs: number | null;
  rs_up: boolean | null;
  vs_ma: number | null;
  chg4: number | null;
  focus: boolean;
  source: "alert" | "backfill";
  created_at: string;
}

export interface SectorMetricRow {
  id: number;
  market: Market;
  week_ending: string;
  sector: string;
  rank: number | null;
  mrs: number | null;
  d4: number | null;
  d13: number | null;
  d26: number | null;
  d52: number | null;
  traded_value: number | null;
  tv_avg10: number | null;
  tv_ratio: number | null;
  is_focus: boolean;
  price_chg_1w: number | null;
  rs_chg_1w: number | null;
  traded_value_chg_1w: number | null;
  rank_move_1w: number | null;
  created_at: string;
}

export interface SectorMapRow {
  id: number;
  market: Market;
  display_name: string;
  tv_symbol: string | null;
  provider_symbol: string | null;
  kind: "sector" | "industry";
}

export interface SectorConstituentRow {
  id: number;
  market: Market;
  sector: string;
  ticker: string;
  updated_at: string;
}

export interface SymbolMapRow {
  id: number;
  market: Market;
  tv_ticker: string;
  kite_symbol: string | null;
  yahoo_symbol: string | null;
  exchange: string | null;
  status: "mapped" | "unmapped";
  notes: string | null;
}

export interface ProviderSessionRow {
  id: number;
  provider: "zerodha";
  access_token_encrypted: string | null;
  expires_at: string | null;
  updated_at: string;
}

export interface QuoteRow {
  id: number;
  text: string;
  author: string | null;
  owner_id: string | null;
  active: boolean;
  created_at: string;
}

export interface BackupLogRow {
  id: number;
  started_at: string;
  finished_at: string | null;
  status: "success" | "failure" | null;
  detail: string | null;
}

export interface HolidayRow {
  id: number;
  market: Market;
  holiday_date: string;
  description: string | null;
}

export interface AllowedUserRow {
  email: string;
}

export interface UserSettingsRow {
  user_id: string;
  theme: Theme;
  timezone: string;
  last_seen_alerts_at: string | null;
  /** No longer used by anything (Safe SWP switched to the classic 4% rule) - kept so an already-entered value isn't silently dropped. */
  birth_year: number | null;
  /** Sidebar section label sitting above NPS and Mutual Funds - renameable, defaults to "Investment". */
  nav_long_term_label: string;
  /** Sidebar section label above Sectors/Watchlist/TV Alerts - renameable, defaults to "Scanner". */
  nav_scanner_label: string;
  /** Sidebar section label above US Market Business/Indian Market Business - renameable, defaults to "Trading". */
  nav_trading_label: string;
  /** Sidebar section label above Personal Space - renameable, defaults to "Journals". */
  nav_journals_label: string;
  /** Sidebar section label above Family Vault - renameable, defaults to "Family". */
  nav_vault_label: string;
  /** Sidebar drag-and-drop customization (direct ask) - null until the user has dragged/edited something, at which point `lib/nav-layout.ts`'s `defaultNavLayout()` output (seeded from the 5 labels above) stops applying and this becomes authoritative. */
  nav_layout: NavLayout | null;
  updated_at: string;
}

/** One sidebar section a user has arranged - `itemIds` are `NavItemId`s from `lib/nav-layout.ts`, kept as plain strings here so this schema file stays dependency-free (every other `lib/*.ts` imports types FROM here, not the other way around). */
export interface NavLayoutSection {
  id: string;
  label: string;
  itemIds: string[];
}

export interface NavLayout {
  sections: NavLayoutSection[];
  /** Your own private names for pages (lib/custom-labels.ts) - key -> name. Absent = built-in names. */
  labels?: Record<string, string>;
  /** Full-site look id (lib/looks.ts) - kept here so picking a look needs no migration. Absent = follow `theme`. */
  look?: string;
  /** Your TradingView chart layout id (lib/tv-chart.ts parseLayoutId) - "Open my TradingView chart" opens it. Kept here so it needs no migration. */
  tvLayout?: string;
}

export interface StrategyTagRow {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}

export interface TradeRow {
  id: string;
  user_id: string;
  market: Market;
  ticker: string;
  buy_date: string;
  quantity: number;
  buy_price: number;
  sell_date: string | null;
  sell_price: number | null;
  strategy_tag_id: string | null;
  alert_id: string | null;
  /** Optional - the R-multiple risk management feature. Null means "no stop set," never a guess. */
  stop_loss: number | null;
  created_at: string;
}

/**
 * One month's manual mutual fund snapshot, per user - replaces the
 * Google Sheet the user used to keep (DECISIONS.md). One aggregate
 * portfolio number, not per-scheme - deliberately simple, matching how
 * the user described tracking it ("overall invested and current
 * amount"). `amount_added` is that month's fresh contribution (0 if
 * none); "total invested to date" is never stored, only derived by
 * summing every month's `amount_added` up to and including that month -
 * one fewer number to type and get wrong each month.
 */
/**
 * A family member's named portfolio within Mutual Funds (DECISIONS.md) -
 * "Self", or anything else the user types ("Wife", "Son", ...). Fully
 * open, no preset set. Every mutual_fund_entries row belongs to exactly
 * one profile.
 */
export interface MutualFundProfileRow {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}

export interface MutualFundEntryRow {
  id: string;
  user_id: string;
  profile_id: string;
  /** yyyy-mm-01 - always the first of the month; there's at most one entry per profile per month. */
  month: string;
  /** Always sip_amount + lumpsum_amount + stp_amount + other_amount (each defaulting to 0) - computed by the app, never typed directly. */
  amount_added: number;
  /** This month's SIP contribution - null means never classified (an entry from before the breakdown existed), not "zero". */
  sip_amount: number | null;
  /** This month's one-off lumpsum contribution - same null convention as sip_amount. */
  lumpsum_amount: number | null;
  /** This month's STP (systematic transfer plan) contribution - same null convention as sip_amount. */
  stp_amount: number | null;
  /** Anything that doesn't fit SIP/lumpsum/STP (or, for an entry predating the breakdown, its entire original amount_added) - same null convention as sip_amount. */
  other_amount: number | null;
  /** Any amount pulled out of the portfolio this month - reduces net invested, since it's money that's no longer in the fund. 0 if none. */
  withdrawal: number;
  /** What the user's own plan called for investing this month - optional, null if no plan was set for that month. Purely informational; never affects the invested/gain math. */
  planned_amount: number | null;
  current_value: number;
  notes: string | null;
  /** Why this month's amount_added is negative (a correction/reversal, say) - null unless amount_added < 0 and the user has explained it. */
  negative_amount_note: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * One month's manual NPS (National Pension System) snapshot, per user -
 * same structural pattern as `MutualFundEntryRow` (DECISIONS.md): one
 * aggregate portfolio number, not per-scheme. `amount_added` is always
 * `sip_amount + lumpsum_amount + stp_amount + other_amount`, computed by
 * the app, never typed directly.
 */
/** What kind of NPS withdrawal a month's `withdrawal` was (migration 0035). Null for no withdrawal, or one recorded before the column existed. */
export type NpsWithdrawalKind = "partial" | "tier2" | "exit" | "other";

export interface NpsEntryRow {
  id: string;
  user_id: string;
  /** yyyy-mm-01 - always the first of the month; there's at most one entry per user per month. */
  month: string;
  amount_added: number;
  /** This month's SIP contribution - null means never classified (an entry from before the breakdown existed), not "zero". */
  sip_amount: number | null;
  /** This month's one-off lumpsum contribution - same null convention as sip_amount. */
  lumpsum_amount: number | null;
  /** This month's STP (systematic transfer plan) contribution - same null convention as sip_amount. */
  stp_amount: number | null;
  /** Anything that doesn't fit SIP/lumpsum/STP (or, for an entry predating the breakdown, its entire original amount_added) - same null convention as sip_amount. */
  other_amount: number | null;
  /** Any amount pulled out of the portfolio this month - reduces net invested, since it's money that's no longer in the fund. 0 if none. */
  withdrawal: number;
  /** Which kind of withdrawal `withdrawal` was - drives the partial-withdrawal limit/count. Optional so rows from before migration 0035 still type-check. */
  withdrawal_kind?: NpsWithdrawalKind | null;
  /** What the user's own plan called for investing this month - optional, null if no plan was set for that month. Purely informational; never affects the invested/gain math. */
  planned_amount: number | null;
  current_value: number;
  notes: string | null;
  /** Why this month's amount_added is negative (a correction/reversal, say) - null unless amount_added < 0 and the user has explained it. */
  negative_amount_note: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * One month's entry from the OLD, manual US swing-trading capital tracker
 * this app replaced with the Capital & Return Tracker ("US Market
 * Business" - deposits/trades/positions, lib/capital-ledger.ts). Nothing
 * writes to this table anymore; it's kept read-only
 * (lib/db/us-trading-capital.ts) purely so a user who still has old
 * entries can one-time import them as deposits/withdrawals.
 */
export interface UsTradingCapitalEntryRow {
  id: string;
  user_id: string;
  /** yyyy-mm-01 - always the first of the month; there's at most one entry per user per month. */
  month: string;
  /** This month's deposit, in USD - the real cash-flow-in for the USD-only annualized return. */
  amount_added: number;
  /** Any USD pulled out this month - reduces net invested, same convention as Mutual Funds/NPS. 0 if none. */
  withdrawal: number;
  /** The rupee amount actually paid for this month's deposit. Reference-only for the USD return; used directly (in preference to deriving it from amount_added * fx_rate) for Real Return when present. Null if not recorded. */
  inr_amount: number | null;
  /** INR-per-USD rate this month's deposit converted at ("conversion rate for this deposit"). Reference-only for the USD return; used to derive an INR-equivalent deposit for Real Return when inr_amount itself isn't given. Null if not recorded. */
  fx_rate: number | null;
  /** INR-per-USD rate as of THIS month's current_value snapshot ("today's USD/INR rate") - what this USD balance would be worth in rupees right now. Only the latest entry's value drives the headline Real Return figure, but every entry carries its own so a real-return-over-time view is possible later. Null if not recorded. */
  value_fx_rate: number | null;
  current_value: number;
  notes: string | null;
  /** Why this month's amount_added is negative (a correction/reversal, say) - null unless amount_added < 0 and the user has explained it. */
  negative_amount_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface StockNoteRow {
  user_id: string;
  market: Market;
  ticker: string;
  note: string | null;
  updated_at: string;
}

export type CashFlowType = "deposit" | "withdrawal" | "dividend" | "fee_other";

/**
 * Capital & Return Tracker (migration 0015, supersedes the
 * us_trading_capital_entries monthly design) - one row per cash movement,
 * dated, the raw material for XIRR and the Phase 2 TWR engine's unit
 * issuance. `amount` is always positive; `type` gives the direction.
 */
export interface CashFlowRow {
  id: string;
  user_id: string;
  market: Market;
  date: string;
  type: CashFlowType;
  amount: number;
  /** The rupee amount actually sent for this deposit. Reference-only - `amount` (USD) is the real cash flow. Null unless recorded, and only meaningful on a 'deposit' row. */
  inr_amount: number | null;
  /** INR-per-USD rate this deposit converted at. Reference-only, same caveat as inr_amount. */
  fx_rate: number | null;
  note: string | null;
  created_at: string;
}

export type TradeSide = "buy" | "sell";

/**
 * One individual buy or sell - not one row per round-trip position like the
 * old `trades` table. FIFO lot matching (lib/fifo.ts) is computed from these
 * rows at read time, never stored, so amending an execution never requires
 * re-deriving stored lot links. `stop_loss` and `alert_id` are only
 * meaningful on a 'buy' row.
 */
export interface TradeExecutionRow {
  id: string;
  user_id: string;
  market: Market;
  date: string;
  symbol: string;
  side: TradeSide;
  qty: number;
  price: number;
  fees: number;
  strategy_tag_id: string | null;
  stop_loss: number | null;
  alert_id: string | null;
  notes: string | null;
  created_at: string;
}

/** Daily close per symbol, shared across users - not per-user, same convention as `price_history`. */
export interface PriceCacheRow {
  id: string;
  symbol: string;
  date: string;
  close: number;
  is_manual_override: boolean;
  created_at: string;
}

/** One row per user per day - drives the Phase 2 NAV/TWR engine. Nothing writes to this yet. */
export interface DailySnapshotRow {
  id: string;
  user_id: string;
  date: string;
  cash: number;
  positions_value: number;
  equity: number;
  units: number;
  nav: number;
  net_contributions: number;
  created_at: string;
}

export type BookStatus = "want_to_read" | "reading" | "finished";

/** Private to one user (direct ask: "this is my personal space") - same per-user convention as Trades/Strategy Tags, not shared. */
export interface BookRow {
  id: string;
  user_id: string;
  title: string;
  author: string | null;
  status: BookStatus | null;
  /** Null until rated. 1-5, only meaningful once the book is finished, but not enforced - a mid-read rating is harmless. */
  rating: number | null;
  review: string | null;
  /** The one big takeaway, shown prominently on the card - distinct from freeform personal_notes insights, which can be many and scattered across chapters. */
  key_takeaway: string | null;
  genre: string | null;
  /** Reading progress, only meaningful while status is 'reading'. Both null until the user starts tracking pages for this book. */
  current_page: number | null;
  total_pages: number | null;
  /** Set once, the first time status becomes 'finished' - drives the reading-stats panel ("finished this year", pace). Never touched again after that, even if status later changes. */
  finished_at: string | null;
  /** A real cover image (https), chosen when the book was added or later from the library. Null = a generated cloth cover is drawn. */
  cover_url: string | null;
  created_at: string;
}

/**
 * Personal Space entries (direct ask: not just book learnings - life
 * goals, what you're studying, where you see yourself in 5 years).
 * `book_id` is optional - only set when an entry is actually about a
 * book. `strategy_tag_name` is free text matched by name against
 * strategy_tags, not a foreign key - lets an entry reuse a trading
 * concept as a tag without a hard schema link to it.
 */
export interface PersonalNoteRow {
  id: string;
  user_id: string;
  book_id: string | null;
  insight: string;
  page_ref: string | null;
  strategy_tag_name: string | null;
  created_at: string;
}

export type LifeEntryCategory =
  | "travel"
  | "wishlist"
  | "dream"
  | "life"
  | "things_to_experience"
  | "financial_plan"
  | "next_action";

/**
 * Personal Space's simple tabs (direct ask: "Home | Travel | Books |
 * Wishlist | Dream | Life | Things to Experience", later extended with
 * Financial Plan and Next Actions - DECISIONS.md) - everything except
 * Books, which has its own tables above. One table + `category`, not
 * one table per category, same "one table + a column" convention as
 * `trades`'s `market` column elsewhere in this app.
 *
 * The fields below `done` are category-specific "tools" (direct ask: each
 * section should have the tools a dedicated site for that topic would
 * have) - each is only ever populated for the category it belongs to and
 * stays null everywhere else, same polymorphic-columns approach as
 * Mutual Funds/NPS's sip/lumpsum/stp/other breakdown:
 *   travel:               location, start_date, end_date, cost, photo_url
 *   wishlist:              price, link, priority
 *   dream, life:           category_tag, target_date
 *   things_to_experience:  category_tag, location, priority
 *   financial_plan:        cost (the target amount, in rupees), target_date
 *   next_action:           priority, target_date (due date)
 * `done` keeps meaning "complete" for this category - "visited" for
 * travel, "achieved" for a financial_plan goal, etc. - same as before
 * this phase. financial_plan/next_action reuse this exact table (no new
 * migration) since every field they need already exists here.
 */
export interface LifeEntryRow {
  id: string;
  user_id: string;
  category: LifeEntryCategory;
  title: string;
  note: string | null;
  done: boolean;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  cost: number | null;
  /** A single resized/compressed photo, stored as a data URL - no object storage in this app yet, and one small photo per entry doesn't need one. */
  photo_url: string | null;
  price: number | null;
  link: string | null;
  priority: "low" | "medium" | "high" | null;
  /** Free-text category tag (e.g. "Career", "Health", "Adventure") - for dream/life/things_to_experience, not a fixed enum since these are personal and open-ended. */
  category_tag: string | null;
  target_date: string | null;
  created_at: string;
}

export type VaultItemCategory = "insurance" | "bank_account" | "loan";

/**
 * Family Vault (DECISIONS.md: "bring things at the same place... one
 * simple login and password they have everything"). Deliberately SHARED
 * across both of this app's accounts, not per-user - there is no
 * `user_id` column, unlike every per-person table above; `created_by_user_id`
 * is audit-only (who added/last touched it), not an access boundary.
 *
 * Same polymorphic-columns approach as LifeEntryRow - most fields are
 * reused across all three categories with a documented per-category
 * meaning:
 *   insurance:    sub_kind = life|health|vehicle|home|other,
 *                 amount_primary = sum assured, amount_secondary = premium,
 *                 due_date = next premium due
 *   bank_account: sub_kind = savings|current|fixed_deposit|recurring_deposit|other,
 *                 amount_primary = FD/RD principal (null for savings/current),
 *                 due_date = maturity date (FD/RD only)
 *   loan:         sub_kind = home|personal|vehicle|credit_card|other,
 *                 amount_primary = outstanding balance, amount_secondary = EMI,
 *                 due_date = next EMI due
 */
export interface VaultItemRow {
  id: string;
  category: VaultItemCategory;
  owner_label: string;
  title: string;
  institution: string;
  sub_kind: string | null;
  /** Never the plaintext policy/account number - see lib/vault/encryption.ts. Decrypted only on an explicit reveal request. */
  identifier_enc: string | null;
  amount_primary: number | null;
  amount_secondary: number | null;
  frequency: "monthly" | "quarterly" | "half_yearly" | "yearly" | "one_time" | null;
  due_date: string | null;
  nominee: string | null;
  notes: string | null;
  created_by_user_id: string | null;
  created_at: string;
  updated_at: string;
}

/** "Who to call" - financial advisor, CA, bank RM, insurance agent. Shared, same as VaultItemRow. */
export interface VaultContactRow {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  created_by_user_id: string | null;
  created_at: string;
  updated_at: string;
}

/** A file attached to one VaultItemRow, or standalone (vault_item_id null - a will, property papers). Bytes live outside Postgres - see lib/vault/storage.ts. */
export interface VaultDocumentRow {
  id: string;
  vault_item_id: string | null;
  title: string;
  storage_path: string;
  file_name: string;
  file_size_bytes: number;
  content_type: string;
  uploaded_by_user_id: string | null;
  created_at: string;
}

export type HabitFrequency = "daily" | "weekly";

/**
 * Personal Space's Habits tab (direct ask: "your habit... type plan").
 * Private per-user. A habit's completions live in a separate table
 * (`HabitCompletionRow`) rather than a `done` flag here, since a habit is
 * tracked over time (every day/week it was kept, not a single yes/no) -
 * fundamentally different from `LifeEntryRow`'s one-shot goals, so it
 * isn't shoehorned into that polymorphic table.
 */
export interface HabitRow {
  id: string;
  user_id: string;
  name: string;
  frequency: HabitFrequency;
  created_at: string;
  archived: boolean;
}

/**
 * One kept instance of a habit. `period_key` is a yyyy-mm-dd calendar date
 * for a daily habit, or that week's Monday (yyyy-mm-dd) for a weekly habit -
 * either way, the unique key a habit can only be completed once per period
 * for (enforced by a unique (habit_id, period_key) constraint), so
 * toggling the same day/week twice is idempotent rather than stacking
 * duplicate rows.
 */
export interface HabitCompletionRow {
  id: string;
  habit_id: string;
  user_id: string;
  period_key: string;
  created_at: string;
}

/**
 * A ticker the user is watching, independent of any specific alert -
 * added via the "Add to ▾" menu's Watchlist option on Sectors, or
 * removed from the Watchlist page itself. Same
 * composite-key convention as StockNoteRow (user_id, market, ticker).
 */
export interface WatchlistItemRow {
  user_id: string;
  market: Market;
  ticker: string;
  exchange: string;
  sector: string | null;
  industry: string | null;
  added_at: string;
}

/**
 * A saved smart-filter over incoming alerts (direct ask: "build/edit an
 * alert rule inside the app itself" rather than only consuming whatever
 * TradingView's Pine boards send). This never creates or edits a
 * TradingView alert itself - it narrows/highlights the alerts that
 * already arrive (matching code removed with Breakouts/Pullbacks, Dec 2026; table kept). Each filter field is null
 * for "any".
 */
export interface AlertRuleRow {
  id: string;
  user_id: string;
  name: string;
  market: Market | null;
  signal_type: SignalType | null;
  grades: Grade[] | null;
  sector: string | null;
  industry: string | null;
  min_quality_score: number | null;
  min_vol_ratio: number | null;
  min_mrs: number | null;
  min_rs_rating: number | null;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * One alert a user has marked reviewed (bulk action on the old
 * Breakouts/Pullbacks pages, removed Dec 2026; the table and its rows are
 * kept and still backed up). `alerts` has no user_id of its own (shared data both
 * accounts see), so "reviewed" - unlike everything else about an alert -
 * is tracked per user in its own table rather than a column on `alerts`.
 */
export interface AlertReviewRow {
  user_id: string;
  alert_id: string;
  reviewed_at: string;
}

/** One calendar year's tweaks for a Zerodha amount - anything left out falls back to the amount's own defaults. */
export interface ZerodhaYearPlan {
  year: number;
  target_pct?: number | null;
  retain_pct?: number | null;
  /** What the year really earned, once known - replaces the target earning in the projection. */
  actual_earning?: number | null;
}

/** An amount kept in Zerodha with its yearly target return and how much of each year's earning stays invested (migration 0031). */
export interface ZerodhaInvestmentRow {
  id: string;
  user_id: string;
  /** 'IN' = amounts in rupees, 'US' = amounts in US dollars (migration 0032). */
  market: Market;
  name: string;
  amount: number;
  start_year: number;
  years: number;
  target_pct: number;
  /** % of each year's earning kept invested; the rest is taken out. */
  retain_pct: number;
  year_plan: ZerodhaYearPlan[];
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type PfEntryKind = "contribution" | "withdrawal" | "opening_balance";

/** One Provident Fund line (migration 0033): a month's contribution, a withdrawal, or the starting balance. */
export interface PfEntryRow {
  id: string;
  user_id: string;
  /** "yyyy-mm-01" */
  month: string;
  kind: PfEntryKind;
  /** Your share (incl. VPF). */
  employee_amount: number;
  /** The company's EPF share. */
  employer_amount: number;
  /** Only for a withdrawal. */
  withdrawal_amount: number;
  note: string | null;
  created_at: string;
  updated_at: string;
}

/** A PF interest rate for the financial year starting April of fy_start (migration 0033). */
export interface PfInterestRateRow {
  user_id: string;
  fy_start: number;
  rate_pct: number;
  updated_at: string;
}

/** Two-step login (migration 0034). One row per signed-in email; `enabled_at` null = set up started but not confirmed. */
export interface AuthMfaRow {
  email: string;
  secret_enc: string;
  enabled_at: string | null;
  last_used_step: number | null;
  recovery_code_hashes: string[];
  created_at: string;
  updated_at: string;
}

/** One sign-in (migration 0034). The session cookie carries `id`; a row with `revoked_at` set no longer works. */
export interface AuthSessionRow {
  id: string;
  email: string;
  created_at: string;
  last_seen_at: string;
  user_agent: string | null;
  ip: string | null;
  used_two_step: boolean;
  revoked_at: string | null;
}

/** Password changed in Settings (migration 0034). Overrides the LOGIN_USERS password for this email. */
export interface AuthPasswordRow {
  email: string;
  password_hash: string;
  updated_at: string;
}

/** A phone/computer fingerprint-or-face key (migration 0039). Only an extra way to pass the second step - never replaces it. */
export interface AuthPasskeyRow {
  id: string; // WebAuthn credential id, base64url
  email: string;
  public_key: string; // base64url COSE key
  counter: number;
  transports: string[];
  label: string;
  created_at: string;
  last_used_at: string | null;
}

/** Money Tools goal (migration 0038). `source`: 'mf_all' | 'mf:<profile id>' | 'manual'. */
export interface MoneyGoalRow {
  id: string;
  user_id: string;
  name: string;
  emoji: string | null;
  target_amount: number;
  target_date: string | null;
  expected_return: number;
  source: string;
  manual_amount: number | null;
  /** Null = plan with the real latest SIP of the source. */
  monthly_override: number | null;
  created_at: string;
}

export type MoneyReminderKind = "sip" | "insurance" | "emi" | "tax" | "other";
export type MoneyReminderFrequency = "monthly" | "quarterly" | "half_yearly" | "yearly" | "one_time";

/** Money Tools reminder (migration 0038). */
export interface MoneyReminderRow {
  id: string;
  user_id: string;
  kind: MoneyReminderKind;
  title: string;
  amount: number | null;
  frequency: MoneyReminderFrequency;
  day_of_month: number | null;
  due_date: string | null;
  remind_days_before: number;
  active: boolean;
  created_at: string;
}
