/**
 * Encrypts the Zerodha Kite access token at rest (BRIEF.md §11:
 * "TOKEN_ENC_KEY: encrypts your Kite login token at rest"). AES-256-GCM via
 * lib/crypto/aes-gcm-field.ts - same reasoning as lib/auth/session.ts's
 * mock-auth cookie signing on why Web Crypto over Node's `crypto` module.
 *
 * TOKEN_ENC_KEY is just "any 32+ character random string" (README) - not
 * necessarily valid key bytes - so it's hashed with SHA-256 first to get
 * exactly 32 bytes for AES-256, whatever the input looks like.
 */

import { createFieldCipher } from "../crypto/aes-gcm-field";

const cipher = createFieldCipher("TOKEN_ENC_KEY", "a Zerodha access token");

export const encryptToken = cipher.encrypt;
export const decryptToken = cipher.decrypt;
