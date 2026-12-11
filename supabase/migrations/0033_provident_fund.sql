-- Provident Fund page (direct ask): monthly EPF contributions (your share
-- and the company's share), withdrawals, an optional opening balance, and
-- the interest rate for each financial year (April-March).
-- Interest is worked out in the app, EPFO style: each month on the running
-- balance, credited at the end of March. Nothing here stores interest.
-- Additive only - two brand-new private tables, nothing existing changes.
create table if not exists pf_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- First day of the month the money went in or came out.
  month date not null,
  kind text not null check (kind in ('contribution', 'withdrawal', 'opening_balance')),
  -- Your share (incl. any VPF) / the company's EPF share. For an opening
  -- balance: what the passbook shows for each side on that date.
  employee_amount numeric not null default 0 check (employee_amount >= 0),
  employer_amount numeric not null default 0 check (employer_amount >= 0),
  -- Only for a withdrawal: the amount taken out.
  withdrawal_amount numeric not null default 0 check (withdrawal_amount >= 0),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pf_entries_user_month_idx on pf_entries (user_id, month);

alter table pf_entries enable row level security;
create policy "user reads own pf_entries" on pf_entries for select using (user_id = auth.uid());
create policy "user writes own pf_entries" on pf_entries for insert with check (user_id = auth.uid());
create policy "user updates own pf_entries" on pf_entries for update using (user_id = auth.uid());
create policy "user deletes own pf_entries" on pf_entries for delete using (user_id = auth.uid());

-- The rate for a financial year that starts in April of fy_start
-- (2025 = FY 2025-26). Years without a row use EPFO's declared rate.
create table if not exists pf_interest_rates (
  user_id uuid not null references auth.users (id) on delete cascade,
  fy_start int not null check (fy_start between 1950 and 2200),
  rate_pct numeric not null check (rate_pct >= 0 and rate_pct <= 30),
  updated_at timestamptz not null default now(),
  primary key (user_id, fy_start)
);

alter table pf_interest_rates enable row level security;
create policy "user reads own pf_interest_rates" on pf_interest_rates for select using (user_id = auth.uid());
create policy "user writes own pf_interest_rates" on pf_interest_rates for insert with check (user_id = auth.uid());
create policy "user updates own pf_interest_rates" on pf_interest_rates for update using (user_id = auth.uid());
create policy "user deletes own pf_interest_rates" on pf_interest_rates for delete using (user_id = auth.uid());
