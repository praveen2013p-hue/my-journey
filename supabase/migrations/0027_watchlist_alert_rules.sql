-- Watchlist (wires up the "Watchlist (soon)" placeholder that already
-- existed on Breakouts/Pullbacks/Sectors' Add to menu) and saved alert
-- rules (direct ask: "build/edit an alert rule inside the app itself"
-- instead of only consuming whatever TradingView's Pine boards send).
-- alert_reviews backs the bulk "mark reviewed" action - alerts is shared
-- data (no user_id of its own), so review state is tracked per user here.

create table watchlist_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  market text not null,
  ticker text not null,
  exchange text not null,
  sector text,
  industry text,
  added_at timestamptz not null default now(),
  primary key (user_id, market, ticker)
);
create index watchlist_items_user_id_idx on watchlist_items (user_id);

create table alert_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  market text,
  signal_type text,
  grades text[],
  sector text,
  industry text,
  min_quality_score numeric,
  min_vol_ratio numeric,
  min_mrs numeric,
  min_rs_rating numeric,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index alert_rules_user_id_idx on alert_rules (user_id);

-- No foreign key to alerts.id: alerts rows can in principle be pruned
-- independently (BRIEF.md §17.5 data-size discipline), and a stale
-- review row pointing at a since-removed alert is harmless.
create table alert_reviews (
  user_id uuid not null references auth.users (id) on delete cascade,
  alert_id uuid not null,
  reviewed_at timestamptz not null default now(),
  primary key (user_id, alert_id)
);
create index alert_reviews_user_id_idx on alert_reviews (user_id);

alter table watchlist_items enable row level security;
alter table alert_rules enable row level security;
alter table alert_reviews enable row level security;

create policy "user reads own watchlist_items" on watchlist_items for select using (user_id = auth.uid());
create policy "user writes own watchlist_items" on watchlist_items for insert with check (user_id = auth.uid());
create policy "user deletes own watchlist_items" on watchlist_items for delete using (user_id = auth.uid());

create policy "user reads own alert_rules" on alert_rules for select using (user_id = auth.uid());
create policy "user writes own alert_rules" on alert_rules for insert with check (user_id = auth.uid());
create policy "user updates own alert_rules" on alert_rules for update using (user_id = auth.uid());
create policy "user deletes own alert_rules" on alert_rules for delete using (user_id = auth.uid());

create policy "user reads own alert_reviews" on alert_reviews for select using (user_id = auth.uid());
create policy "user writes own alert_reviews" on alert_reviews for insert with check (user_id = auth.uid());
create policy "user deletes own alert_reviews" on alert_reviews for delete using (user_id = auth.uid());
