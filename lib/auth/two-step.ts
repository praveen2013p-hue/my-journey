/**
 * Two-step login (authenticator app codes + one-time recovery codes).
 * Business rules live here; storage is lib/db/auth-security.ts, the code
 * maths is lib/auth/totp.ts.
 *
 * Lockout safety, in order of how easy they are to use:
 *  1. Two-step only turns ON after a code from the app has been typed back
 *     correctly (so the app is definitely set up).
 *  2. Ten one-time recovery codes, shown once at set-up.
 *  3. Emergency switch: set TWO_STEP_EMERGENCY_OFF=1 in Vercel and redeploy
 *     - password alone works again until it is removed.
 *  4. Delete the person's row from auth_mfa in the Supabase dashboard.
 *
 * The TOTP secret is stored encrypted with a key derived from
 * VAULT_ENC_KEY (separate derived key, see createFieldCipher's context) -
 * not MOCK_AUTH_SECRET, because rotating that is the "sign everyone out"
 * kill switch and must never also break two-step login.
 */

import QRCode from "qrcode";
import { createFieldCipher } from "../crypto/aes-gcm-field";
import { deleteAllPasskeys, deleteMfa, getMfa, savePendingMfa, updateMfa } from "../db/auth-security";
import { generateRecoveryCodes, hashRecoveryCode, looksLikeRecoveryCode } from "./recovery-codes";
import { generateTotpSecret, otpauthUri, verifyTotp } from "./totp";

const secretCipher = createFieldCipher("VAULT_ENC_KEY", "a two-step login secret", "mj-two-step-totp");

function isTwoStepEmergencyOff(): boolean {
  const v = process.env.TWO_STEP_EMERGENCY_OFF;
  return v === "1" || v === "true";
}

export interface TwoStepStatus {
  enabled: boolean;
  recoveryCodesLeft: number;
  emergencyOff: boolean;
}

export async function getTwoStepStatus(email: string): Promise<TwoStepStatus> {
  const row = await getMfa(email);
  return {
    enabled: Boolean(row?.enabled_at),
    recoveryCodesLeft: row?.enabled_at ? row.recovery_code_hashes.length : 0,
    emergencyOff: isTwoStepEmergencyOff(),
  };
}

/** Does this sign-in need a code after the password? */
export async function isTwoStepRequired(email: string): Promise<boolean> {
  if (isTwoStepEmergencyOff()) return false;
  const row = await getMfa(email);
  return Boolean(row?.enabled_at);
}

/**
 * Step 1 of set-up: a new secret, saved but NOT active. Returns what the
 * Settings page shows: a QR code (SVG markup) and the same key as text.
 * Refuses if two-step is already on (turn it off first).
 */
export async function startTwoStepSetup(
  email: string,
  accountLabel: string,
): Promise<{ secret: string; qrSvg: string } | { error: "already_enabled" }> {
  const existing = await getMfa(email);
  if (existing?.enabled_at) return { error: "already_enabled" };
  const secret = generateTotpSecret();
  await savePendingMfa(email, await secretCipher.encrypt(secret));
  const qrSvg = await QRCode.toString(otpauthUri(secret, accountLabel), {
    type: "svg",
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#ffffff" },
  });
  return { secret, qrSvg };
}

/** Step 2 of set-up: the first good code turns two-step ON and returns the recovery codes (shown once). */
export async function confirmTwoStepSetup(
  email: string,
  code: string,
): Promise<{ recoveryCodes: string[] } | { error: "no_setup" | "already_enabled" | "wrong_code" }> {
  const row = await getMfa(email);
  if (!row) return { error: "no_setup" };
  if (row.enabled_at) return { error: "already_enabled" };
  const step = await verifyTotp(await secretCipher.decrypt(row.secret_enc), code);
  if (step === null) return { error: "wrong_code" };
  const recoveryCodes = generateRecoveryCodes();
  await updateMfa(email, {
    enabled_at: new Date().toISOString(),
    last_used_step: step,
    recovery_code_hashes: await Promise.all(recoveryCodes.map(hashRecoveryCode)),
  });
  return { recoveryCodes };
}

/**
 * Checks a code typed at sign-in (or before a sensitive Settings change):
 * either the 6-digit app code, or one recovery code (which is then used up).
 */
export async function checkTwoStepCode(
  email: string,
  code: string,
): Promise<{ ok: true; usedRecoveryCode: boolean; recoveryCodesLeft: number } | { ok: false }> {
  const row = await getMfa(email);
  if (!row?.enabled_at) return { ok: false };

  if (looksLikeRecoveryCode(code)) {
    const hash = await hashRecoveryCode(code);
    if (!row.recovery_code_hashes.includes(hash)) return { ok: false };
    const left = row.recovery_code_hashes.filter((h) => h !== hash);
    await updateMfa(email, { recovery_code_hashes: left });
    return { ok: true, usedRecoveryCode: true, recoveryCodesLeft: left.length };
  }

  const step = await verifyTotp(await secretCipher.decrypt(row.secret_enc), code, {
    lastUsedStep: row.last_used_step,
  });
  if (step === null) return { ok: false };
  await updateMfa(email, { last_used_step: step });
  return { ok: true, usedRecoveryCode: false, recoveryCodesLeft: row.recovery_code_hashes.length };
}

/** Turning it off needs a current code (or recovery code), so a borrowed unlocked laptop can't do it. */
export async function disableTwoStep(email: string, code: string): Promise<{ ok: boolean }> {
  const check = await checkTwoStepCode(email, code);
  if (!check.ok) return { ok: false };
  await deleteMfa(email);
  await deleteAllPasskeys(email); // phone keys only make sense on top of two-step
  return { ok: true };
}

/** Cancels a half-finished set-up (never touches an enabled one). */
export async function cancelTwoStepSetup(email: string): Promise<void> {
  const row = await getMfa(email);
  if (row && !row.enabled_at) await deleteMfa(email);
}

export async function regenerateRecoveryCodes(
  email: string,
  code: string,
): Promise<{ recoveryCodes: string[] } | { error: "wrong_code" }> {
  const check = await checkTwoStepCode(email, code);
  if (!check.ok) return { error: "wrong_code" };
  const recoveryCodes = generateRecoveryCodes();
  await updateMfa(email, { recovery_code_hashes: await Promise.all(recoveryCodes.map(hashRecoveryCode)) });
  return { recoveryCodes };
}
