-- Personal Space's 5 simple tabs (direct ask: "Home | Travel | Books |
-- Wishlist | Dream | Life | Things to Experience"). One table + a
-- `category` column (same convention as `trades`/`cash_flows`'s `market`
-- column elsewhere in this app), not five separate tables. "Books" is not
-- a category here - it already has its own tables (books/personal_notes)
-- from migration 0019 and keeps working exactly as before; this table is
-- only for the 5 non-book tabs. Private to one user, same convention as
-- books/personal_notes.
create table life_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in ('travel', 'wishlist', 'dream', 'life', 'things_to_experience')),
  title text not null,
  note text,
  -- "Achieved/done" toggle (direct ask), works the same across all 5
  -- categories even where it reads a little oddly (e.g. a "Life" entry) -
  -- simpler than making it category-specific.
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index life_entries_user_category_idx on life_entries (user_id, category);

alter table life_entries enable row level security;

create policy "user reads own life_entries" on life_entries for select using (user_id = auth.uid());
create policy "user writes own life_entries" on life_entries for insert with check (user_id = auth.uid());
create policy "user updates own life_entries" on life_entries for update using (user_id = auth.uid());
create policy "user deletes own life_entries" on life_entries for delete using (user_id = auth.uid());
