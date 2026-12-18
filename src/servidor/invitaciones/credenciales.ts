/**
 * The two pieces of an invitation and how they are stored:
 *
 *  - LINK: a random 256-bit token. It goes by email. Only its HASH (SHA-256) is stored in the database:
 *    the token is already random and long, so a simple hash is enough (it cannot be guessed or tried).
 *  - CODE: `JAH-XXXX-XXXX` (8 characters from an alphabet without look-alikes, ~39 bits). The owner sees it ONCE and
 *    hands it over through ANOTHER channel. It is short and therefore guessable by brute force if the database leaks: it is stored
 *    as a keyed HMAC (the key is not in the database) tied to the invitation; in addition, 5 failures lock it.
 *
 * Pure functions: they do not touch the database (so they are easy to test).
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/** 31 characters without 0/O nor 1/I/L, so it can be dictated over the phone without confusion (~5 bits each). */
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Link token: 256 bits in base64url (no `+`, `/` or `=`, suitable for a URL). */
export const generarToken = (): string => randomBytes(32).toString("base64url");

/** Hash of the token (the only thing stored). */
export const hashToken = (token: string): string =>
  createHash("sha256").update("jah:invitacion-token:v1:").update(token).digest("hex");

/** Readable code `JAH-XXXX-XXXX`, with cryptographic randomness (`randomInt` has no modulo bias). */
export function generarCodigo(): string {
  const trozo = () =>
    Array.from({ length: 4 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");
  return `JAH-${trozo()}-${trozo()}`;
}

/**
 * Canonical form of what the person types: uppercase and without spaces or hyphens, and without the `JAH` prefix.
 * This way "jah-abcd-efgh", "JAH ABCD EFGH" and "abcdefgh" are the same code.
 */
export function normalizarCodigo(texto: string): string {
  const limpio = texto.toUpperCase().replace(/[\s-]+/g, "");
  return limpio.startsWith("JAH") ? limpio.slice(3) : limpio;
}

/** HMAC of the code, tied to ITS invitation (copying it to another row would not work). */
export function hmacCodigo(claveSello: Buffer, idInvitacion: string, codigo: string): string {
  return createHmac("sha256", claveSello)
    .update(`jah:invitacion-codigo:v1:${idInvitacion}:`)
    .update(normalizarCodigo(codigo))
    .digest("hex");
}

/** Constant-time comparison of two hexadecimal fingerprints (it does not reveal at which position they differ). */
export function huellasIguales(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}
