/**
 * Repository for login security (migration 0034): `auth_mfa` (two-step
 * login secrets + recovery code hashes) and `auth_sessions` (one row per
 * sign-in, so a session can be signed out from the server).
 *
 * Lockout safety: if the migration hasn't been applied yet (table
 * missing), every read here answers "feature not available" instead of
 * throwing - login keeps working exactly as before, with no two-step
 * check and no session tracking. Real database errors still throw.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { AuthMfaRow, AuthPasskeyRow, AuthPasswordRow, AuthSessionRow } from "./schema-types";

/** PostgREST "table not in schema cache" / Postgres "undefined table". */
function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "PGRST205" || error.code === "42P01" || /does not exist|schema cache/i.test(error.message ?? "");
}

function warnMissing(table: string): void {
  console.warn(`[auth-security] table ${table} not found - run migration 0034. Feature is off until then.`);
}

// ---------------------------------------------------------------- two-step

export async function getMfa(email: string): Promise<AuthMfaRow | null> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseServiceClient().from("auth_mfa").select("*").eq("email", email).maybeSingle();
    if (isMissingTable(error)) {
      warnMissing("auth_mfa");
      return null;
    }
    if (error) throw error;
    return (data as AuthMfaRow) ?? null;
  }
  const store = await readStore();
  return store.auth_mfa.find((r) => r.email === email) ?? null;
}

/** True once the tables exist (Supabase) - the Settings page hides the controls otherwise. */
export async function isLoginSecurityAvailable(): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;
  const { error } = await getSupabaseServiceClient().from("auth_sessions").select("id").limit(1);
  if (isMissingTable(error)) return false;
  if (error) throw error;
  return true;
}

/** Starts (or restarts) set-up with a new secret. Two-step stays OFF until confirmMfa. */
export async function savePendingMfa(email: string, secretEnc: string): Promise<void> {
  const now = new Date().toISOString();
  const row = {
    email,
    secret_enc: secretEnc,
    enabled_at: null,
    last_used_step: null,
    recovery_code_hashes: [] as string[],
    updated_at: now,
  };
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("auth_mfa").upsert(row, { onConflict: "email" });
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.auth_mfa = store.auth_mfa.filter((r) => r.email !== email);
    store.auth_mfa.push({ ...row, created_at: now });
  });
}

export async function updateMfa(
  email: string,
  patch: Partial<Pick<AuthMfaRow, "enabled_at" | "last_used_step" | "recovery_code_hashes">>,
): Promise<void> {
  const full = { ...patch, updated_at: new Date().toISOString() };
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("auth_mfa").update(full).eq("email", email);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    const row = store.auth_mfa.find((r) => r.email === email);
    if (row) Object.assign(row, full);
  });
}

export async function deleteMfa(email: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("auth_mfa").delete().eq("email", email);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.auth_mfa = store.auth_mfa.filter((r) => r.email !== email);
  });
}

// ---------------------------------------------------------------- sessions

/** Returns the new session id, or null when session tracking isn't available yet (no table). */
export async function createAuthSession(input: {
  email: string;
  userAgent: string | null;
  ip: string | null;
  usedTwoStep: boolean;
}): Promise<string | null> {
  const now = new Date().toISOString();
  const row: AuthSessionRow = {
    id: crypto.randomUUID(),
    email: input.email,
    created_at: now,
    last_seen_at: now,
    user_agent: input.userAgent?.slice(0, 300) ?? null,
    ip: input.ip?.slice(0, 64) ?? null,
    used_two_step: input.usedTwoStep,
    revoked_at: null,
  };
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("auth_sessions").insert(row);
    if (isMissingTable(error)) {
      warnMissing("auth_sessions");
      return null;
    }
    if (error) throw error;
    return row.id;
  }
  await mutateStore((store) => {
    store.auth_sessions.push(row);
  });
  return row.id;
}

export type SessionLookup =
  | { kind: "untracked" } // no table yet - legacy behaviour
  | { kind: "active"; row: AuthSessionRow }
  | { kind: "invalid" }; // revoked, unknown id, or wrong owner

export async function lookupAuthSession(id: string | undefined, email: string): Promise<SessionLookup> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    if (!id) {
      // A cookie from before session tracking: fine only while there is no table.
      const { error } = await supabase.from("auth_sessions").select("id").limit(1);
      if (isMissingTable(error)) return { kind: "untracked" };
      if (error) throw error;
      return { kind: "invalid" };
    }
    const { data, error } = await supabase.from("auth_sessions").select("*").eq("id", id).maybeSingle();
    if (isMissingTable(error)) return { kind: "untracked" };
    if (error) throw error;
    const row = data as AuthSessionRow | null;
    if (!row || row.revoked_at || row.email !== email) return { kind: "invalid" };
    return { kind: "active", row };
  }
  if (!id) return { kind: "invalid" };
  const store = await readStore();
  const row = store.auth_sessions.find((r) => r.id === id);
  if (!row || row.revoked_at || row.email !== email) return { kind: "invalid" };
  return { kind: "active", row };
}

export async function touchAuthSession(id: string): Promise<void> {
  const now = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("auth_sessions").update({ last_seen_at: now }).eq("id", id);
    if (error) console.warn("[auth-security] could not update last_seen_at", error.message);
    return;
  }
  await mutateStore((store) => {
    const row = store.auth_sessions.find((r) => r.id === id);
    if (row) row.last_seen_at = now;
  });
}

/** Active sessions for one person, newest activity first. */
export async function listAuthSessions(email: string): Promise<AuthSessionRow[]> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseServiceClient()
      .from("auth_sessions")
      .select("*")
      .eq("email", email)
      .is("revoked_at", null)
      .order("last_seen_at", { ascending: false })
      .limit(50);
    if (isMissingTable(error)) return [];
    if (error) throw error;
    return data as AuthSessionRow[];
  }
  const store = await readStore();
  return store.auth_sessions
    .filter((r) => r.email === email && !r.revoked_at)
    .sort((a, b) => (a.last_seen_at < b.last_seen_at ? 1 : -1));
}

/** Signs out one session (only if it belongs to `email`). */
export async function revokeAuthSession(id: string, email: string): Promise<void> {
  const now = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient()
      .from("auth_sessions")
      .update({ revoked_at: now })
      .eq("id", id)
      .eq("email", email)
      .is("revoked_at", null);
    if (isMissingTable(error)) return;
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    const row = store.auth_sessions.find((r) => r.id === id && r.email === email && !r.revoked_at);
    if (row) row.revoked_at = now;
  });
}

/** "Sign out everywhere else": every session of `email` except `keepId`. Returns how many were signed out. */
export async function revokeOtherAuthSessions(email: string, keepId: string | undefined): Promise<number> {
  const now = new Date().toISOString();
  if (isSupabaseConfigured()) {
    let query = getSupabaseServiceClient()
      .from("auth_sessions")
      .update({ revoked_at: now })
      .eq("email", email)
      .is("revoked_at", null);
    if (keepId) query = query.neq("id", keepId);
    const { data, error } = await query.select("id");
    if (isMissingTable(error)) return 0;
    if (error) throw error;
    return data?.length ?? 0;
  }
  return mutateStore((store) => {
    let n = 0;
    for (const row of store.auth_sessions) {
      if (row.email === email && !row.revoked_at && row.id !== keepId) {
        row.revoked_at = now;
        n++;
      }
    }
    return n;
  });
}

// ---------------------------------------------------------------- passwords

/** The hash of a password changed in Settings, or null (use LOGIN_USERS). Missing table = null. */
export async function getPasswordOverride(email: string): Promise<string | null> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseServiceClient()
      .from("auth_passwords")
      .select("password_hash")
      .eq("email", email)
      .maybeSingle();
    if (isMissingTable(error)) return null;
    if (error) throw error;
    return (data?.password_hash as string | undefined) ?? null;
  }
  const store = await readStore();
  return store.auth_passwords.find((r) => r.email === email)?.password_hash ?? null;
}

export async function setPasswordOverride(email: string, passwordHash: string): Promise<void> {
  const row: AuthPasswordRow = { email, password_hash: passwordHash, updated_at: new Date().toISOString() };
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("auth_passwords").upsert(row, { onConflict: "email" });
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.auth_passwords = store.auth_passwords.filter((r) => r.email !== email);
    store.auth_passwords.push(row);
  });
}

/** When the password was last changed in Settings (null = still the original). */
export async function getPasswordChangedAt(email: string): Promise<string | null> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseServiceClient()
      .from("auth_passwords")
      .select("updated_at")
      .eq("email", email)
      .maybeSingle();
    if (isMissingTable(error)) return null;
    if (error) throw error;
    return (data?.updated_at as string | undefined) ?? null;
  }
  const store = await readStore();
  return store.auth_passwords.find((r) => r.email === email)?.updated_at ?? null;
}

// ---------------------------------------------------------------- passkeys (migration 0038)
// Table missing => behaves as "no passkeys" so sign-in keeps working.

export async function listPasskeys(email: string): Promise<AuthPasskeyRow[]> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseServiceClient()
      .from("auth_passkeys")
      .select("*")
      .eq("email", email)
      .order("created_at");
    if (isMissingTable(error)) return [];
    if (error) throw error;
    return (data ?? []) as AuthPasskeyRow[];
  }
  const store = await readStore();
  return store.auth_passkeys.filter((r) => r.email === email);
}

export async function addPasskey(row: Omit<AuthPasskeyRow, "created_at" | "last_used_at">): Promise<void> {
  const full: AuthPasskeyRow = { ...row, created_at: new Date().toISOString(), last_used_at: null };
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("auth_passkeys").insert(full);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.auth_passkeys.push(full);
  });
}

export async function touchPasskey(id: string, counter: number): Promise<void> {
  const patch = { counter, last_used_at: new Date().toISOString() };
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("auth_passkeys").update(patch).eq("id", id);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    const r = store.auth_passkeys.find((p) => p.id === id);
    if (r) Object.assign(r, patch);
  });
}

export async function deletePasskey(email: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("auth_passkeys").delete().eq("email", email).eq("id", id);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.auth_passkeys = store.auth_passkeys.filter((r) => !(r.email === email && r.id === id));
  });
}

export async function deleteAllPasskeys(email: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("auth_passkeys").delete().eq("email", email);
    if (isMissingTable(error)) return;
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.auth_passkeys = store.auth_passkeys.filter((r) => r.email !== email);
  });
}
