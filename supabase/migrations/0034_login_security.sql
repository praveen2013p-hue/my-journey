-- Login security (Dec 2026 "10/10" pass). Additive only: two new tables,
-- nothing existing is changed.
--
-- auth_mfa: two-step login (authenticator app). One row per sign-in email.
--   secret_enc is AES-GCM encrypted (lib/auth/two-step.ts, key derived from
--   VAULT_ENC_KEY). recovery_code_hashes holds SHA-256 hashes only.
--   enabled_at null = set-up started but never confirmed (not enforced).
--   Emergency: delete a row here and that person signs in with the
--   password alone again.
--
-- auth_sessions: one row per sign-in. The session cookie carries the id;
--   setting revoked_at (Settings > Signed-in devices, or Sign out) makes
--   that cookie stop working immediately, even if someone copied it.
--
-- auth_passwords: a password changed in Settings > Security (scrypt hash
--   only). When a row exists it replaces the LOGIN_USERS password for that
--   email; delete the row and the original LOGIN_USERS password works again
--   (the "forgot my new password" way back in).
--
-- Keyed by email, not auth.users id: login is this app's own
-- username/password (LOGIN_USERS), not Supabase Auth (DECISIONS.md).
-- Service-role only: RLS on with no policies, so the anon/authenticated
-- keys can't read or write either table.

create table if not exists auth_mfa (
  email text primary key,
  secret_enc text not null,
  enabled_at timestamptz,
  last_used_step bigint,
  recovery_code_hashes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists auth_sessions (
  id uuid primary key,
  email text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  user_agent text,
  ip text,
  used_two_step boolean not null default false,
  revoked_at timestamptz
);
create table if not exists auth_passwords (
  email text primary key,
  password_hash text not null,
  updated_at timestamptz not null default now()
);

create index if not exists auth_sessions_email_active_idx on auth_sessions (email) where revoked_at is null;

alter table auth_mfa enable row level security;
alter table auth_sessions enable row level security;
alter table auth_passwords enable row level security;
