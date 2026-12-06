-- Family Vault (direct ask: "bring things at the same place where with one
-- simple login and password they have everything" - insurance, bank
-- accounts/FDs, loans, and documents, so family can find and act on them
-- in an emergency). Deliberately SHARED data, not per-user like
-- trades/life_entries: both of this app's two accounts must see every
-- record regardless of who added it, so this follows app_settings/
-- quotes/sector_map's "shared data" convention (is_allowed_user(), §1 of
-- 0001_init.sql), not the "per-user data" one.
--
-- One table + a `category` column (same convention as life_entries'
-- category, trades'/cash_flows' market) rather than three near-identical
-- tables for insurance/bank_account/loan - most columns are reused across
-- all three with a documented per-category meaning, same as life_entries'
-- shared `priority`/`category_tag`/`target_date` columns.
create table vault_items (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('insurance', 'bank_account', 'loan')),
  -- Free text (e.g. "Self", "Spouse", "Joint") - whose asset this is, for
  -- display/filtering only. Deliberately not a real name baked into a
  -- check constraint: this migration is committed to git, a person's name
  -- isn't.
  owner_label text not null default 'Self',
  title text not null,
  -- Insurer (insurance) / bank name (bank_account) / lender (loan).
  institution text not null,
  -- insurance: life/health/vehicle/home/other. bank_account:
  -- savings/current/fixed_deposit/recurring_deposit/other. loan:
  -- home/personal/vehicle/credit_card/other. Free text, validated per
  -- category in the API layer (lib/db/vault-items.ts) rather than a DB
  -- check, since the valid set differs by category.
  sub_kind text,
  -- Policy number / account number / loan account number - encrypted at
  -- rest (lib/vault/encryption.ts, VAULT_ENC_KEY). Never sent to the
  -- client in full except on an explicit "reveal" request.
  identifier_enc text,
  -- Sum assured (insurance) / FD-RD principal (bank_account) / outstanding
  -- balance (loan). Null where not applicable (e.g. a savings account).
  amount_primary numeric,
  -- Premium (insurance) / EMI (loan). Not used for bank_account.
  amount_secondary numeric,
  -- monthly/quarterly/half_yearly/yearly/one_time - how often
  -- amount_secondary recurs. Free text, same reasoning as sub_kind.
  frequency text,
  -- The next date this record's dashboard reminder cares about: next
  -- premium due (insurance) / next EMI due (loan) / maturity date
  -- (bank_account's FD/RD). One shared column so the reminder widget
  -- (lib/vault/reminders.ts) queries across all three categories at once.
  due_date date,
  nominee text,
  notes text,
  created_by_user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vault_items_category_idx on vault_items (category);
create index vault_items_due_date_idx on vault_items (due_date) where due_date is not null;

-- "Who to call" - financial advisor, CA, bank RM, insurance agent. Simple
-- and category-free on purpose (direct ask: "+ important documents &
-- contacts").
create table vault_contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text,
  phone text,
  email text,
  notes text,
  created_by_user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A document attached to one vault_items row (the policy PDF, an FD
-- receipt, a loan statement), or standalone (vault_item_id null - a will,
-- property papers) - direct ask: "with the documents also. they can
-- download and claim if any." The bytes themselves live in Supabase
-- Storage (private bucket) or a local dev temp dir, never a public URL -
-- see lib/vault/storage.ts.
create table vault_documents (
  id uuid primary key default gen_random_uuid(),
  vault_item_id uuid references vault_items (id) on delete cascade,
  title text not null,
  storage_path text not null,
  file_name text not null,
  file_size_bytes bigint not null,
  content_type text not null,
  uploaded_by_user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index vault_documents_vault_item_id_idx on vault_documents (vault_item_id);

alter table vault_items enable row level security;
alter table vault_contacts enable row level security;
alter table vault_documents enable row level security;

create policy "allowed users can read vault_items" on vault_items for select using (is_allowed_user());
create policy "allowed users can read vault_contacts" on vault_contacts for select using (is_allowed_user());
create policy "allowed users can read vault_documents" on vault_documents for select using (is_allowed_user());
-- No insert/update/delete policies for anon/authenticated on any of the
-- three above: only the service-role key (server-side only) writes them,
-- same as app_settings/quotes/sector_map.
