-- Personal Space's Habits tab (direct ask: "your habit... type plan").
-- Private per-user, same convention as life_entries/personal_notes
-- (user_id = auth.uid() policies), not shared like vault_items.
--
-- A habit's completions live in their own table rather than a `done`
-- flag on the habit row, since a habit is tracked over time - every
-- day/week it was kept, not a single yes/no (life_entries' `done` is the
-- right shape for a one-shot goal, not for this).
create table habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  frequency text not null check (frequency in ('daily', 'weekly')),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index habits_user_id_idx on habits (user_id);

-- period_key is a yyyy-mm-dd calendar date for a daily habit, or that
-- week's Monday (yyyy-mm-dd) for a weekly habit - either way, the key a
-- habit can only be completed once per period for. The unique constraint
-- makes toggling the same day/week twice idempotent rather than stacking
-- duplicate rows.
create table habit_completions (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references habits (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  period_key text not null,
  created_at timestamptz not null default now(),
  unique (habit_id, period_key)
);
create index habit_completions_habit_id_idx on habit_completions (habit_id);
create index habit_completions_user_id_idx on habit_completions (user_id);

alter table habits enable row level security;
alter table habit_completions enable row level security;

create policy "user reads own habits" on habits for select using (user_id = auth.uid());
create policy "user writes own habits" on habits for insert with check (user_id = auth.uid());
create policy "user updates own habits" on habits for update using (user_id = auth.uid());
create policy "user deletes own habits" on habits for delete using (user_id = auth.uid());

create policy "user reads own habit_completions" on habit_completions for select using (user_id = auth.uid());
create policy "user writes own habit_completions" on habit_completions for insert with check (user_id = auth.uid());
create policy "user deletes own habit_completions" on habit_completions for delete using (user_id = auth.uid());
