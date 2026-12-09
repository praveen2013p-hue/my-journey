-- Supabase advisor: "Function Search Path Mutable" on is_allowed_user().
-- Pin search_path so the function can't be tricked by a session that's
-- changed its own search_path into resolving `allowed_users` against a
-- different (attacker-controlled) schema. Behavior is unchanged - the
-- table really does live in `public`.
create or replace function is_allowed_user()
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1 from allowed_users where email = auth.jwt() ->> 'email'
  );
$$;
