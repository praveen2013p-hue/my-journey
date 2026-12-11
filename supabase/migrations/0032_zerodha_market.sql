-- Zerodha India / US toggle (direct ask): which market an amount is in.
-- 'IN' amounts are in rupees, 'US' amounts in US dollars (converted at the
-- live USD/INR rate for Net Worth). Additive only - existing rows become 'IN'.
alter table zerodha_investments add column if not exists market text not null default 'IN' check (market in ('IN', 'US'));
