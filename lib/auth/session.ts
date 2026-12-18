/**
 * Session cookie for this app's own username/password login
 * (`app/api/auth/login`, lib/auth/login-credentials.ts) - a signed,
 * HMAC-protected cookie, not a JWT and not Supabase's own session format,
 * since Supabase Auth itself is never used for sign-in (DECISIONS.md).
 *
 * Uses the Web Crypto API (`crypto.subtle`), not Node's `crypto` module,
 * so the same code works in both `proxy.ts` (edge runtime) and Node server
 * components.
 */

export const SESSION_COOKIE_NAME = "mj_session";
export const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export interface MockSessionPayload {
  email: string;
  issuedAt: number;
  // Resolved once at login (lib/auth/supabase-user-id.ts) so every later
  // page load can read it straight off the cookie instead of re-hitting
  // Supabase's Admin API. Optional only so a cookie issued before this
  // field existed still verifies - dal.ts falls back to resolving it for
  // those until they expire/re-login.
  userId?: string;
  // Row id in auth_sessions (migration 0034) - lets this one sign-in be
  // signed out from the server. Missing only on cookies issued before
  // session tracking, or while the table doesn't exist yet.
  sid?: string;
}

/** Short-lived cookie between "password OK" and "6-digit code OK" (two-step login). */
export const MFA_PENDING_COOKIE_NAME = "mj_mfa_pending";
export const MFA_PENDING_MAX_AGE = 5 * 60; // 5 minutes to type the code
/** Only ever sent to the code-check route. */
export const MFA_PENDING_COOKIE_PATH = "/api/auth/two-step";

export interface MfaPendingPayload {
  kind: "mfa_pending";
  email: string;
  issuedAt: number;
}

function getSecret(): string {
  const secret = process.env.MOCK_AUTH_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "MOCK_AUTH_SECRET must be set in production. Mock auth is a Phase 1 " +
        "stand-in for real Google OAuth — see DECISIONS.md.",
    );
  }
  return "dev-only-insecure-mock-auth-secret";
}

function toBase64Url(bytes: Uint8Array | ArrayBuffer): string {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of buf) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function signPayload(payload: object): Promise<string> {
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await hmacKey();
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(signature)}`;
}

export async function createSessionCookieValue(email: string, userId?: string, sid?: string): Promise<string> {
  const payload: MockSessionPayload = { email, issuedAt: Date.now(), userId, sid };
  return signPayload(payload);
}

export async function createMfaPendingCookieValue(email: string): Promise<string> {
  const payload: MfaPendingPayload = { kind: "mfa_pending", email, issuedAt: Date.now() };
  return signPayload(payload);
}

/** Checks the half-way cookie: signed by us, the right kind, and under 5 minutes old. */
export async function verifyMfaPendingCookieValue(value: string | undefined | null): Promise<MfaPendingPayload | null> {
  const payload = await verifySignedPayload(value);
  if (!payload || payload.kind !== "mfa_pending" || typeof payload.email !== "string") return null;
  if (typeof payload.issuedAt !== "number") return null;
  const ageMs = Date.now() - payload.issuedAt;
  if (ageMs > MFA_PENDING_MAX_AGE * 1000 || ageMs < -5 * 60_000) return null;
  return payload as unknown as MfaPendingPayload;
}

/**
 * Short-lived signed cookie holding a fingerprint/face (WebAuthn) challenge
 * between "here is the challenge" and "here is the signed answer".
 * kind "register" = adding a phone in Settings; "login" = signing in.
 */
export const PASSKEY_CHALLENGE_COOKIE = "mj_passkey_challenge";
export const PASSKEY_CHALLENGE_MAX_AGE = 5 * 60;

export async function createPasskeyChallengeCookieValue(
  kind: "register" | "login",
  email: string,
  challenge: string,
): Promise<string> {
  return signPayload({ kind: `passkey_${kind}`, email, challenge, issuedAt: Date.now() });
}

export async function verifyPasskeyChallengeCookieValue(
  value: string | undefined | null,
  kind: "register" | "login",
): Promise<{ email: string; challenge: string } | null> {
  const p = await verifySignedPayload(value);
  if (!p || p.kind !== `passkey_${kind}` || typeof p.email !== "string" || typeof p.challenge !== "string") return null;
  if (typeof p.issuedAt !== "number") return null;
  const ageMs = Date.now() - p.issuedAt;
  if (ageMs > PASSKEY_CHALLENGE_MAX_AGE * 1000 || ageMs < -5 * 60_000) return null;
  return { email: p.email, challenge: p.challenge };
}

async function verifySignedPayload(value: string | undefined | null): Promise<Record<string, unknown> | null> {
  if (!value) return null;
  const dotIndex = value.indexOf(".");
  if (dotIndex < 0) return null;
  const payloadB64 = value.slice(0, dotIndex);
  const signatureB64 = value.slice(dotIndex + 1);
  if (!payloadB64 || !signatureB64) return null;
  try {
    const key = await hmacKey();
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(signatureB64) as BufferSource,
      new TextEncoder().encode(payloadB64) as BufferSource,
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    return payload && typeof payload === "object" ? payload : null;
  } catch {
    return null;
  }
}

export async function verifySessionCookieValue(
  value: string | undefined | null,
): Promise<MockSessionPayload | null> {
  if (!value) return null;
  const dotIndex = value.indexOf(".");
  if (dotIndex < 0) return null;
  const payloadB64 = value.slice(0, dotIndex);
  const signatureB64 = value.slice(dotIndex + 1);
  if (!payloadB64 || !signatureB64) return null;

  try {
    const key = await hmacKey();
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(signatureB64) as BufferSource,
      new TextEncoder().encode(payloadB64) as BufferSource,
    );
    if (!valid) return null;

    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    if (typeof payload?.email !== "string" || typeof payload?.issuedAt !== "number") {
      return null;
    }
    // A two-step "half-way" cookie (or any other signed kind) is never a session.
    if (payload.kind !== undefined) return null;
    // The browser drops the cookie after SESSION_COOKIE_MAX_AGE, but a
    // copied cookie value would otherwise stay valid forever - enforce the
    // same lifetime on the server (security pass, Dec 2026). Rotating
    // MOCK_AUTH_SECRET signs everyone out at once.
    const ageMs = Date.now() - payload.issuedAt;
    if (ageMs > SESSION_COOKIE_MAX_AGE * 1000 || ageMs < -5 * 60_000) return null;
    return payload as MockSessionPayload;
  } catch {
    return null;
  }
}

/*
 * Vault unlock (audit, Dec 2026): showing a full policy/account number needs
 * a fresh check (two-step code, or password when two-step is off). Passing
 * it sets this short cookie for 10 minutes, tied to this sign-in.
 */
export const VAULT_UNLOCK_COOKIE_NAME = "mj_vault_unlock";
export const VAULT_UNLOCK_MAX_AGE = 10 * 60;

export interface VaultUnlockPayload {
  kind: "vault_unlock";
  email: string;
  sid?: string;
  issuedAt: number;
}

export async function createVaultUnlockCookieValue(email: string, sid?: string): Promise<string> {
  const payload: VaultUnlockPayload = { kind: "vault_unlock", email, sid, issuedAt: Date.now() };
  return signPayload(payload);
}

/** Valid only for the same person and the same sign-in, and under 10 minutes old. */
export async function verifyVaultUnlockCookieValue(
  value: string | undefined | null,
  expect: { email: string; sid?: string },
  now = Date.now(),
): Promise<boolean> {
  const payload = await verifySignedPayload(value);
  if (!payload || payload.kind !== "vault_unlock") return false;
  if (typeof payload.email !== "string" || payload.email.toLowerCase() !== expect.email.toLowerCase()) return false;
  if ((payload.sid ?? undefined) !== (expect.sid ?? undefined)) return false;
  if (typeof payload.issuedAt !== "number") return false;
  const age = now - payload.issuedAt;
  return age >= -60_000 && age <= VAULT_UNLOCK_MAX_AGE * 1000;
}
