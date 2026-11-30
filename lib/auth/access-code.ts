/**
 * Extra gate in front of the Phase 1 mock login (direct ask: "I want my
 * data to be fully secured and safe"). The mock login itself only checks
 * the submitted email against `ALLOWED_EMAILS` - anyone who finds the
 * app's URL could otherwise sign in as either account with no credential
 * at all. This adds a shared secret (`LOGIN_ACCESS_CODE`) both account
 * holders know, checked before the email allow-list.
 *
 * Uses the Web Crypto API, not string `===`, so comparing the candidate
 * against the real code doesn't leak how many leading characters matched
 * via response timing.
 */

function getConfiguredCode(): string | null {
  const code = process.env.LOGIN_ACCESS_CODE;
  return code && code.length > 0 ? code : null;
}

/** False means the login page should warn that no code is set - signing in is then wide open, same as before this gate existed. */
export function isAccessCodeConfigured(): boolean {
  return getConfiguredCode() !== null;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** True when no code is configured yet, so an unconfigured gate never locks anyone out - same behavior as `ALLOWED_EMAILS` being empty. */
export async function isAccessCodeValid(candidate: string): Promise<boolean> {
  const configured = getConfiguredCode();
  if (configured === null) return true;
  const [candidateHash, configuredHash] = await Promise.all([sha256Hex(candidate), sha256Hex(configured)]);
  return candidateHash === configuredHash;
}
