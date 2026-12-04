-- Per-section "blogger" tools for Personal Space (direct ask: each
-- section should have the tools a dedicated site for that topic would
-- have). Adds category-specific columns to the existing life_entries
-- table and new tracking fields to books, rather than new tables -
-- same "one table + columns" convention already used for life_entries'
-- category and Mutual Funds/NPS's sip/lumpsum/stp/other breakdown.

alter table life_entries
  add column location text,
  add column start_date date,
  add column end_date date,
  add column cost numeric,
  add column photo_url text,
  add column price numeric,
  add column link text,
  add column priority text check (priority in ('low', 'medium', 'high')),
  add column category_tag text,
  add column target_date date;

alter table books
  add column rating smallint check (rating between 1 and 5),
  add column review text,
  add column key_takeaway text,
  add column genre text,
  add column current_page integer,
  add column total_pages integer,
  add column finished_at timestamptz;
