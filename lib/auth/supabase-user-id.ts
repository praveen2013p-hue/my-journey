/**
 * Maps the mock session's email to a real Supabase Auth user id.
 *
 * Every per-user table (`trades`, `strategy_tags`, `user_settings`,
 * `stock_notes`, `books`, `personal_notes`) has `user_id uuid references
 * auth.users (id)` - a real foreign key. The mock-auth session (still in
 * use until real Google sign-in is wired up) only has an email string, not
 * a UUID, so inserting `user_id: email` would fail outright the moment
 * Supabase is connected.
 *
 * Instead: look up (or lazily create, `email_confirm: true`, no password)
 * an `auth.users` row for that email via the service-role admin API, and
 * use its real id. This keeps "pick your account" working exactly as
 * before while making every per-user table Supabase-compatible right now,
 * without waiting on full Google OAuth. When real Google sign-in is wired
 * up later, signing in with the same email is expected to link to this
 * same row (Supabase matches existing users by email by default) - worth
 * re-confirming at that point, not assumed here.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "../db/config";

const cache = new Map<string, string>();

export function __resetSupabaseUserIdCacheForTests(): void {
  cache.clear();
}

/**
 * `listUsers()` defaults to 50 users/page - this app only ever has a
 * handful of real accounts (BRIEF.md: 2 family members, Supabase's own
 * project ID confirms a single small org), so one page of 1000 covers it
 * comfortably rather than adding a pagination loop for a scale this app
 * will never reach.
 */
async function findExistingUser(
  supabase: ReturnType<typeof getSupabaseServiceClient>,
  email: string,
) {
  const { data: list, error: listError } = await supabase.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  return list.users.find((u) => u.email === email);
}

export async function resolveSupabaseUserId(email: string): Promise<string> {
  if (!isSupabaseConfigured()) return email;

  const cached = cache.get(email);
  if (cached) return cached;

  const supabase = getSupabaseServiceClient();

  let user = await findExistingUser(supabase, email);

  if (!user) {
    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    if (createError) {
      // Two concurrent first-logins for the same brand-new email can both
      // reach this point (e.g. two cold-started serverless instances) -
      // the loser gets "email_exists"/"user_already_exists" from the
      // winner's createUser, not a real failure. Re-fetch instead of
      // crashing the request; only a genuinely different error propagates.
      const code = (createError as { code?: string }).code;
      if (code !== "email_exists" && code !== "user_already_exists") throw createError;
      user = await findExistingUser(supabase, email);
      if (!user) throw createError;
    } else {
      user = created.user;
    }
  }

  cache.set(email, user.id);
  return user.id;
}
