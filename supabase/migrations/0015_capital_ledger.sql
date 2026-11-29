-- Capital & Return Tracker (direct ask - supersedes the us_trading_capital_entries
-- monthly-entry design from migration 0013, per the user's explicit choice to
-- replace it). Two new per-user ledger tables plus two shared/derived tables:
--
--   - cash_flows: every deposit/withdrawal/dividend/fee, dated - the raw
--     material for XIRR and for the TWR engine's unit issuance (Phase 2).
--   - trade_executions: every individual buy/sell, one row per execution (not
--     one row per round-trip position like the old `trades` table) - FIFO
--     lot matching is computed in application code (lib/fifo.ts), never
--     stored, so a trade can be amended without having to re-derive stored
--     lot links. Journal/Performance now read a FIFO-matched view of this
--     table instead of the old `trades` table (lib/journal-data.ts) - the
--     old `trades` table is left in place, untouched, so nothing is lost;
--     new trades are written here only.
--   - price_cache: daily closes per symbol, shared across users (same
--     convention as the existing market-wide `price_history` table) - not
--     per-user, no RLS user scoping needed.
--   - daily_snapshots: one row per user per day, driving Phase 2's NAV/TWR
--     engine. Schema only in this migration; nothing writes to it yet.
--
-- All four are brand new tables with no existing production data, so (like
-- nps_entries/us_trading_capital_entries before them) the full column set
-- goes in from the start.

create table cash_flows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  type text not null check (type in ('deposit', 'withdrawal', 'dividend', 'fee_other')),
  -- Always a positive amount in USD; `type` gives the direction (BRIEF: cash
  -- is derived as deposits - withdrawals + dividends - buys - fees + sells).
  amount numeric not null check (amount > 0),
  note text,
  created_at timestamptz not null default now()
);
create index cash_flows_user_id_idx on cash_flows (user_id);
create index cash_flows_user_date_idx on cash_flows (user_id, date);

create table trade_executions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  symbol text not null,
  side text not null check (side in ('buy', 'sell')),
  -- Fractional shares allowed (numeric, not integer).
  qty numeric not null check (qty > 0),
  price numeric not null check (price > 0),
  fees numeric not null default 0 check (fees >= 0),
  strategy_tag_id uuid references strategy_tags (id) on delete set null,
  -- Only meaningful on a 'buy' row - the stop set at entry, for the R-multiple
  -- feature (same meaning as the old trades.stop_loss). Null means "no stop."
  stop_loss numeric,
  -- Only meaningful on a 'buy' row - carries forward the old trades.alert_id
  -- link so Quality Calibration (lib/quality-calibration.ts) keeps working
  -- once Journal reads from this table.
  alert_id uuid references alerts (id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);
create index trade_executions_user_id_idx on trade_executions (user_id);
create index trade_executions_user_symbol_idx on trade_executions (user_id, symbol);

create table price_cache (
  id uuid primary key default gen_random_uuid(),
  symbol text not null,
  date date not null,
  close numeric not null check (close > 0),
  is_manual_override boolean not null default false,
  created_at timestamptz not null default now(),
  unique (symbol, date)
);

create table daily_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  cash numeric not null,
  positions_value numeric not null,
  equity numeric not null,
  units numeric not null,
  nav numeric not null,
  net_contributions numeric not null,
  created_at timestamptz not null default now(),
  unique (user_id, date)
);
create index daily_snapshots_user_date_idx on daily_snapshots (user_id, date);

alter table cash_flows enable row level security;
alter table trade_executions enable row level security;
alter table daily_snapshots enable row level security;
-- price_cache is shared market data, not per-user (same convention as the
-- existing `price_history` table) - read-only for everyone, writes are
-- service-role only (the cron job / manual-override admin action).
alter table price_cache enable row level security;

create policy "user reads own cash_flows" on cash_flows for select using (user_id = auth.uid());
create policy "user writes own cash_flows" on cash_flows for insert with check (user_id = auth.uid());
create policy "user updates own cash_flows" on cash_flows for update using (user_id = auth.uid());
create policy "user deletes own cash_flows" on cash_flows for delete using (user_id = auth.uid());

create policy "user reads own trade_executions" on trade_executions for select using (user_id = auth.uid());
create policy "user writes own trade_executions" on trade_executions for insert with check (user_id = auth.uid());
create policy "user updates own trade_executions" on trade_executions for update using (user_id = auth.uid());
create policy "user deletes own trade_executions" on trade_executions for delete using (user_id = auth.uid());

create policy "user reads own daily_snapshots" on daily_snapshots for select using (user_id = auth.uid());
create policy "user writes own daily_snapshots" on daily_snapshots for insert with check (user_id = auth.uid());
create policy "user updates own daily_snapshots" on daily_snapshots for update using (user_id = auth.uid());

create policy "allowed users can read price_cache" on price_cache for select using (is_allowed_user());
-- No insert/update policy on price_cache for anon/authenticated: only the
-- service-role key (cron job, manual-override admin action) writes it.

-- ============================================================================
-- Optional one-time backfill - run this block ONLY if you want to carry your
-- existing Journal trades forward into the new ledger (additive: this never
-- deletes or modifies the old `trades` table). Safe to run more than once up
-- until trade_executions has rows, since it only inserts.
-- ============================================================================
-- insert into trade_executions (user_id, date, symbol, side, qty, price, strategy_tag_id, stop_loss, alert_id, created_at)
-- select user_id, buy_date, ticker, 'buy', quantity, buy_price, strategy_tag_id, stop_loss, alert_id, created_at
-- from trades;
--
-- insert into trade_executions (user_id, date, symbol, side, qty, price, created_at)
-- select user_id, sell_date, ticker, 'sell', quantity, sell_price, created_at
-- from trades
-- where sell_date is not null and sell_price is not null;
