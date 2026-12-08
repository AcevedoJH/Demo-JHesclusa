/**
 * Fingerprint (hash) of an email for the blocked-emails list and the history of measures.
 *
 * Why a keyed HMAC and not a plain SHA-256? An email is easy to guess: with a simple hash, whoever
 * stole the database could try millions of known emails and recognise whom we blocked. With a secret
 * key (which is NOT in the database) that attempt is impossible. The key is derived from the service's seal key
 * with a "domain tag", so it is good for nothing else and nothing else uses it by chance.
 */
import { createHmac } from "node:crypto";

/** Leaves the email in its canonical form: no spaces and lowercase (so "Ana@X.com" and "ana@x.com" are the same). */
export const normalizarCorreo = (correo: string): string => correo.trim().toLowerCase();

/**
 * Canonical form used for the fingerprint.
 *
 * NOTE: the additional rules used to recognise the same mailbox written in other ways are deliberately NOT published,
 * for security reasons. In this public repository only the basic normalisation is applied.
 */
export function canonicoParaHuella(correo: string): string {
  return normalizarCorreo(correo);
}

export function huellaCorreo(claveSello: Buffer, correo: string): string {
  return createHmac("sha256", claveSello)
    .update("jah:correo-bloqueado:v1:")
    .update(canonicoParaHuella(correo))
    .digest("hex");
}
