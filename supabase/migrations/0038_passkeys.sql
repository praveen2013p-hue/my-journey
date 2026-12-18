-- Fingerprint / face unlock (WebAuthn passkeys), Dec 2026. Additive only.
-- An EXTRA way to pass the second step of sign-in (after the password),
-- only for accounts that already have two-step login on. The authenticator
-- app code and recovery codes keep working exactly as before.
-- Stores only the PUBLIC key; the private key never leaves the phone.
-- Service-role only: RLS on with no policies.
-- Lockout way out: delete the row(s) here, or use a recovery code.

create table if not exists public.auth_passkeys (
  id text primary key,                 -- WebAuthn credential id (base64url)
  email text not null,
  public_key text not null,            -- base64url COSE public key
  counter bigint not null default 0,
  transports text[] not null default '{}',
  label text not null default 'This device',
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists auth_passkeys_email_idx on public.auth_passkeys (email);
alter table public.auth_passkeys enable row level security;
