-- NPS withdrawals (DECISIONS.md, "NPS withdrawals"): which kind of
-- withdrawal a month's `withdrawal` amount was, so the app can check the
-- PFRDA partial-withdrawal limits (25% of own contributions, at most 4
-- before 60, 4 years apart). Additive and nullable - existing rows keep
-- null ("not classified"), nothing else changes.
alter table nps_entries
  add column if not exists withdrawal_kind text
  check (withdrawal_kind is null or withdrawal_kind in ('partial', 'tier2', 'exit', 'other'));
