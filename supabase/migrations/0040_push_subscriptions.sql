-- 0040 (Dec 2026): phone push notifications (Web Push).
-- NOT applied automatically. Run once in the Supabase SQL editor.
--
-- push_subscriptions: one row per browser/phone that turned notifications on.
--   `prefs` holds the on/off per type: {"alerts":true,"targets":true,"due":true}.
-- push_sent_log: remembers what was already sent (e.g. "stop:<trade id>:2026-12-18")
--   so a daily check never sends the same message twice.
-- Both are written only by the server (service role); RLS on, no policies.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  prefs jsonb not null default '{"alerts":true,"targets":true,"due":true}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

create table if not exists public.push_sent_log (
  key text primary key,
  sent_at timestamptz not null default now()
);
alter table public.push_sent_log enable row level security;
