/**
 * Encrypts Family Vault's sensitive free-text fields at rest - policy
 * numbers, bank/loan account numbers (DECISIONS.md: "fully secured
 * personal website" for insurance/accounts/loans a family member would
 * need in an emergency). Separate key from TOKEN_ENC_KEY (Kite) so the
 * two can be rotated independently - this one protects real family
 * financial PII, not a revocable trading-API token.
 */

import { createFieldCipher } from "../crypto/aes-gcm-field";

const cipher = createFieldCipher("VAULT_ENC_KEY", "a Family Vault identifier (policy/account number)");

export const encryptVaultField = cipher.encrypt;
export const decryptVaultField = cipher.decrypt;
