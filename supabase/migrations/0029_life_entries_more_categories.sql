-- The app has offered "Financial Plan" and "Next Actions" tabs (categories
-- 'financial_plan' and 'next_action') for a while, but the live
-- life_entries check constraint from 0021 only allows the original five,
-- so saving into those tabs fails. Widen the constraint. Additive only:
-- every existing row already satisfies the new list.
alter table life_entries drop constraint if exists life_entries_category_check;
alter table life_entries add constraint life_entries_category_check
  check (category in ('travel', 'wishlist', 'dream', 'life', 'things_to_experience', 'financial_plan', 'next_action'));
