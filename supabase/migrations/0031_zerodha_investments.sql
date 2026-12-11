-- Zerodha page (direct ask): amounts kept in Zerodha, each with a yearly
-- target return % and how much of each year's earnings stays invested.
-- `year_plan` holds per-calendar-year overrides and the actual earning
-- once known: [{ "year": 2027, "target_pct": 18, "retain_pct": 60, "actual_earning": 120000 }].
-- Additive only - a brand-new private table, nothing existing changes.
create table if not exists zerodha_investments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  amount numeric not null check (amount >= 0),
  start_year int not null,
  years int not null default 10 check (years between 1 and 50),
  target_pct numeric not null default 15,
  retain_pct numeric not null default 100 check (retain_pct between 0 and 100),
  year_plan jsonb not null default '[]'::jsonb,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists zerodha_investments_user_id_idx on zerodha_investments (user_id);

alter table zerodha_investments enable row level security;
create policy "user reads own zerodha_investments" on zerodha_investments for select using (user_id = auth.uid());
create policy "user writes own zerodha_investments" on zerodha_investments for insert with check (user_id = auth.uid());
create policy "user updates own zerodha_investments" on zerodha_investments for update using (user_id = auth.uid());
create policy "user deletes own zerodha_investments" on zerodha_investments for delete using (user_id = auth.uid());
