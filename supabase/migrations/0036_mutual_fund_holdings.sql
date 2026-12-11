-- Mutual Funds "Invested funds" tab (DECISIONS.md, "Mutual Funds redesign"):
-- the list of schemes each family profile holds, so every fund can be
-- tracked on its own (SIP, money in, units, live NAV). Purely additive:
-- the month-by-month totals in mutual_fund_entries stay the source for
-- every existing number (value, XIRR, goal tracker, net worth); this
-- table never changes them.
create table if not exists public.mutual_fund_holdings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid not null references public.mutual_fund_profiles (id) on delete cascade,
  scheme_name text not null,
  -- AMFI scheme code, for the latest NAV (null = typed by hand).
  scheme_code text,
  amc text,
  category text not null default 'equity'
    check (category in ('equity', 'elss', 'index', 'hybrid_equity', 'hybrid_debt', 'debt', 'liquid', 'international', 'gold', 'other')),
  plan text check (plan is null or plan in ('direct', 'regular')),
  sip_amount numeric not null default 0,
  sip_day smallint check (sip_day is null or sip_day between 1 and 31),
  invested_amount numeric not null default 0,
  units numeric,
  -- Value typed by hand, used when there are no units or NAV.
  current_value numeric,
  -- Latest NAV fetched for scheme_code, and its date.
  nav numeric,
  nav_date date,
  started_on date,
  status text not null default 'active' check (status in ('active', 'paused', 'redeemed')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mutual_fund_holdings_user_profile_idx on public.mutual_fund_holdings (user_id, profile_id);

alter table public.mutual_fund_holdings enable row level security;

create policy "user reads own mutual_fund_holdings" on public.mutual_fund_holdings for select using (user_id = auth.uid());
create policy "user writes own mutual_fund_holdings" on public.mutual_fund_holdings for insert with check (user_id = auth.uid());
create policy "user updates own mutual_fund_holdings" on public.mutual_fund_holdings for update using (user_id = auth.uid());
create policy "user deletes own mutual_fund_holdings" on public.mutual_fund_holdings for delete using (user_id = auth.uid());
