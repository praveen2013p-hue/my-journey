-- Another renameable sidebar section label (DECISIONS.md), same pattern as
-- migration 0014: "Journals" above Personal Space (direct ask: "shift the
-- personal space in the Journals section").
alter table public.user_settings
  add column if not exists nav_journals_label text not null default 'Journals';
