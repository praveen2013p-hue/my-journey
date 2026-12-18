-- Money Tools page (goal tracker + reminders). Purely additive, two new
-- private per-user tables; nothing existing changes. The page tolerates
-- these tables being missing (it shows "not switched on yet"), so this can
-- be applied after the code is live.
create table if not exists public.money_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  emoji text,
  target_amount numeric not null check (target_amount > 0),
  -- Optional deadline (yyyy-mm-dd).
  target_date date,
  expected_return numeric not null default 12 check (expected_return >= 0 and expected_return <= 30),
  -- Where the "saved so far" comes from: 'mf_all' (every family mutual-fund
  -- profile), 'mf:<profile id>' (one profile) or 'manual' (manual_amount).
  source text not null default 'mf_all',
  manual_amount numeric,
  -- Monthly amount to plan with. Null = use the real latest SIP of the source.
  monthly_override numeric,
  created_at timestamptz not null default now()
);
create index if not exists money_goals_user_idx on public.money_goals (user_id);

create table if not exists public.money_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'other' check (kind in ('sip', 'insurance', 'emi', 'tax', 'other')),
  title text not null,
  amount numeric,
  frequency text not null default 'monthly' check (frequency in ('monthly', 'quarterly', 'half_yearly', 'yearly', 'one_time')),
  -- For monthly rules: the day of the month (31 = last day in short months).
  day_of_month smallint check (day_of_month is null or day_of_month between 1 and 31),
  -- Anchor / next due date for every other frequency.
  due_date date,
  remind_days_before smallint not null default 3 check (remind_days_before between 0 and 60),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists money_reminders_user_idx on public.money_reminders (user_id);

alter table public.money_goals enable row level security;
alter table public.money_reminders enable row level security;

create policy "user reads own money_goals" on public.money_goals for select using (user_id = auth.uid());
create policy "user writes own money_goals" on public.money_goals for insert with check (user_id = auth.uid());
create policy "user updates own money_goals" on public.money_goals for update using (user_id = auth.uid());
create policy "user deletes own money_goals" on public.money_goals for delete using (user_id = auth.uid());

create policy "user reads own money_reminders" on public.money_reminders for select using (user_id = auth.uid());
create policy "user writes own money_reminders" on public.money_reminders for insert with check (user_id = auth.uid());
create policy "user updates own money_reminders" on public.money_reminders for update using (user_id = auth.uid());
create policy "user deletes own money_reminders" on public.money_reminders for delete using (user_id = auth.uid());
