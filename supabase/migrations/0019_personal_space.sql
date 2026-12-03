-- Reworks migration 0018's shared "Book Notes" into a private "Personal
-- Space" (direct ask: "This is my personal space... I want it private",
-- "entries can optionally link to a book"). Drops and recreates rather
-- than altering: this feature shipped only hours before this change and
-- has no real production data yet, so there's nothing to migrate forward.
--
--   - books: now per-user (user_id), not shared. `created_by` dropped -
--     user_id already says who it belongs to.
--   - personal_notes (renamed from book_notes): `book_id` is now nullable
--     - a life-goal/study/reflection entry isn't about any book. Still
--     per-user, still has the optional page_ref/strategy_tag_name fields.
drop table if exists book_notes;
drop table if exists books;

create table books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  author text,
  status text check (status in ('want_to_read', 'reading', 'finished')),
  created_at timestamptz not null default now()
);
create index books_user_id_idx on books (user_id);

create table personal_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Optional - a life-goal/study entry isn't about any book.
  book_id uuid references books (id) on delete cascade,
  insight text not null,
  page_ref text,
  strategy_tag_name text,
  created_at timestamptz not null default now()
);
create index personal_notes_user_id_idx on personal_notes (user_id);
create index personal_notes_book_id_idx on personal_notes (book_id);

alter table books enable row level security;
alter table personal_notes enable row level security;

create policy "user reads own books" on books for select using (user_id = auth.uid());
create policy "user writes own books" on books for insert with check (user_id = auth.uid());
create policy "user updates own books" on books for update using (user_id = auth.uid());
create policy "user deletes own books" on books for delete using (user_id = auth.uid());

create policy "user reads own personal_notes" on personal_notes for select using (user_id = auth.uid());
create policy "user writes own personal_notes" on personal_notes for insert with check (user_id = auth.uid());
create policy "user updates own personal_notes" on personal_notes for update using (user_id = auth.uid());
create policy "user deletes own personal_notes" on personal_notes for delete using (user_id = auth.uid());
