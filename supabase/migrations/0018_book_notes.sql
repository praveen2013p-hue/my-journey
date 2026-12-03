-- Book Notes (direct ask): a shared knowledge base of technical-analysis
-- learnings from books. Shared between both allowed users, not per-user
-- like Trades/Strategy Tags - this is knowledge, not personal financial
-- data (same "allowed users can read" convention as alerts/sector_map).
-- `strategy_tag_name` is free text matched by name against strategy_tags,
-- never a foreign key - strategy_tags is per-user, so a shared note can't
-- reference one person's exact tag row. `created_by` is the creating
-- user's email (the handle this app uses everywhere, not a real
-- auth.users foreign key) for attribution display only - nothing scopes
-- reads or writes by it.

create table books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author text,
  status text check (status in ('want_to_read', 'reading', 'finished')),
  created_by text,
  created_at timestamptz not null default now()
);

create table book_notes (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references books (id) on delete cascade,
  insight text not null,
  page_ref text,
  strategy_tag_name text,
  created_by text,
  created_at timestamptz not null default now()
);
create index book_notes_book_id_idx on book_notes (book_id);

alter table books enable row level security;
alter table book_notes enable row level security;

create policy "allowed users can read books" on books for select using (is_allowed_user());
create policy "allowed users can read book_notes" on book_notes for select using (is_allowed_user());
-- No insert/update/delete policy for anon/authenticated: writes go through
-- the service-role key only, same convention as every other table here -
-- the API routes check the session cookie, then write with the service
-- role key, which bypasses RLS.
