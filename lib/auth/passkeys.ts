/**
 * Fingerprint / face unlock (WebAuthn passkeys) - an EXTRA way to pass the
 * second step of sign-in, never a replacement:
 *  - password is always asked first;
 *  - only works for accounts that already have two-step login ON;
 *  - the authenticator-app code and recovery codes keep working;
 *  - removing two-step removes the phone keys too.
 * Only the public key is stored (auth_passkeys, migration 0039).
 */

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { addPasskey, listPasskeys, touchPasskey } from "../db/auth-security";

type Transport = "ble" | "cable" | "hybrid" | "internal" | "nfc" | "smart-card" | "usb";

/** Relying party derived from the request, so the same code works on localhost, previews and the real domain. */
export function relyingParty(request: Request): { rpID: string; origin: string } {
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host).split(",")[0].trim();
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? new URL(request.url).protocol.replace(":", "");
  return { rpID: host.replace(/:\d+$/, ""), origin: `${proto}://${host}` };
}

const RP_NAME = "My Journey";

export async function makeRegistrationOptions(request: Request, email: string) {
  const { rpID } = relyingParty(request);
  const existing = await listPasskeys(email);
  return generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userName: email,
    userID: new TextEncoder().encode(email),
    attestationType: "none",
    excludeCredentials: existing.map((p) => ({ id: p.id, transports: p.transports as Transport[] })),
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
  });
}

export async function finishRegistration(
  request: Request,
  email: string,
  challenge: string,
  response: RegistrationResponseJSON,
  label: string,
): Promise<boolean> {
  const { rpID, origin } = relyingParty(request);
  try {
    const v = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });
    if (!v.verified) return false;
    const c = v.registrationInfo.credential;
    await addPasskey({
      id: c.id,
      email,
      public_key: Buffer.from(c.publicKey).toString("base64url"),
      counter: c.counter,
      transports: (c.transports ?? []) as string[],
      label: label.trim().slice(0, 40) || "This device",
    });
    return true;
  } catch {
    return false;
  }
}

export async function makeLoginOptions(request: Request, email: string) {
  const { rpID } = relyingParty(request);
  const keys = await listPasskeys(email);
  if (keys.length === 0) return null;
  return generateAuthenticationOptions({
    rpID,
    userVerification: "required",
    allowCredentials: keys.map((p) => ({ id: p.id, transports: p.transports as Transport[] })),
  });
}

export async function finishLogin(
  request: Request,
  email: string,
  challenge: string,
  response: AuthenticationResponseJSON,
): Promise<boolean> {
  const { rpID, origin } = relyingParty(request);
  const key = (await listPasskeys(email)).find((p) => p.id === response.id);
  if (!key) return false;
  try {
    const v = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: key.id,
        publicKey: new Uint8Array(Buffer.from(key.public_key, "base64url")),
        counter: Number(key.counter),
        transports: key.transports as Transport[],
      },
    });
    if (!v.verified) return false;
    await touchPasskey(key.id, v.authenticationInfo.newCounter);
    return true;
  } catch {
    return false;
  }
}
