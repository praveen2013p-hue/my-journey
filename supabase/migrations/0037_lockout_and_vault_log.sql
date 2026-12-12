-- 0037 (audit, Dec 2026)
-- 1) login_lockouts: wrong-password / wrong-code counts shared by every
--    server instance, so a lockout survives cold starts (was memory only).
-- 2) vault_access_log: one row each time a full vault number is shown.
-- Both are written only by the server (service role); RLS on, no policies.

create table if not exists public.login_lockouts (
  key text primary key,
  failures timestamptz[] not null default '{}',
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.login_lockouts enable row level security;

create table if not exists public.vault_access_log (
  id bigint generated always as identity primary key,
  item_id uuid not null,
  viewer_email text not null,
  viewed_at timestamptz not null default now()
);
create index if not exists vault_access_log_item_idx on public.vault_access_log (item_id, viewed_at desc);
alter table public.vault_access_log enable row level security;
