-- Another renameable sidebar section label (DECISIONS.md), same pattern as
-- migrations 0014/0020: "Family" above Family Vault, which had been sitting
-- as a bare, unlabeled item between the Journals section and Settings -
-- every other group in the sidebar has a labeled section except this one.
alter table public.user_settings
  add column if not exists nav_vault_label text not null default 'Family';
