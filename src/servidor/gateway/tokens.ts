/**
 * Gateway tokens: the credential with which Claude Code reaches the MCP servers through the panel.
 * It is NOT an Anthropic credential: authentication towards Anthropic is handled by
 * Claude Code with the person's account.
 *
 * Rules:
 *  - The full value is generated here, returned ONCE when created and NOT stored: in the
 *    database only its FINGERPRINT (SHA-256) remains.
 *  - It is 256 bits of randomness, so a fast fingerprint (SHA-256) is enough: there is nothing to guess by
 *    brute force (unlike a person's password, which does use argon2id).
 *  - The `jhes_` prefix only makes the token recognisable (in a secret scanner, for instance).
 */
import { createHash, randomBytes } from "node:crypto";

export const PREFIJO_TOKEN = "jhes_";

/** A new token: prefix + 32 random bytes in base64url (43 characters). */
export function generarToken(): string {
  return PREFIJO_TOKEN + randomBytes(32).toString("base64url");
}

/** The fingerprint (SHA-256 in hexadecimal) that is stored and used to look the token up. */
export function huellaDe(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
