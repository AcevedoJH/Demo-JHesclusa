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
 * Canonical form FOR THE FINGERPRINT: besides lowercase, it collapses the aliases pointing to the same inbox, so that
 * someone who was blocked cannot register again with `ana+2@x.com` or `a.na@gmail.com` (basic evasion):
 *  - `+tag` is removed on any domain (almost every provider supports it);
 *  - dots in the local part are ignored ONLY on Gmail (other domains do distinguish them);
 *  - `googlemail.com` and `gmail.com` are the same.
 * It is only used for the fingerprint: the email confirmation when blocking or deleting still compares the email as typed.
 */
export function canonicoParaHuella(correo: string): string {
  const limpio = normalizarCorreo(correo);
  const arroba = limpio.lastIndexOf("@");
  if (arroba < 1) return limpio;
  let local = limpio.slice(0, arroba);
  let dominio = limpio.slice(arroba + 1);
  if (dominio === "googlemail.com") dominio = "gmail.com";
  const mas = local.indexOf("+");
  if (mas > 0) local = local.slice(0, mas);
  if (dominio === "gmail.com") local = local.replaceAll(".", "");
  return `${local}@${dominio}`;
}

export function huellaCorreo(claveSello: Buffer, correo: string): string {
  return createHmac("sha256", claveSello)
    .update("jah:correo-bloqueado:v1:")
    .update(canonicoParaHuella(correo))
    .digest("hex");
}
