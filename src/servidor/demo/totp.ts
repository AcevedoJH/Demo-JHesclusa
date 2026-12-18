/**
 * Minimal TOTP (RFC 6238: HMAC-SHA1, 30 s, 6 digits) from a BASE32 seed, the format every authenticator app uses.
 * The demo needs it to show the current code of the fake privileged accounts (nobody can scan a QR for them).
 */
import { createHmac } from "node:crypto";

const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** Decodes base32 (RFC 4648, no padding needed). */
function decodificarBase32(texto: string): Buffer {
  let bits = 0;
  let valor = 0;
  const salida: number[] = [];
  for (const c of texto.replace(/=+$/, "").toUpperCase()) {
    const i = ALFABETO.indexOf(c);
    if (i < 0) throw new Error("invalid base32");
    valor = (valor << 5) | i;
    bits += 5;
    if (bits >= 8) {
      salida.push((valor >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(salida);
}

/** The 6-digit code valid at `ahora` (ms since epoch). */
export function codigoTotp(semillaBase32: string, ahora: number = Date.now()): string {
  const contador = Math.floor(ahora / 1000 / 30);
  const mensaje = Buffer.alloc(8);
  mensaje.writeBigUInt64BE(BigInt(contador));
  const h = createHmac("sha1", decodificarBase32(semillaBase32)).update(mensaje).digest();
  const desplazamiento = h[h.length - 1]! & 0xf;
  const n = h.readUInt32BE(desplazamiento) & 0x7fffffff;
  return String(n % 1_000_000).padStart(6, "0");
}

/** Seconds left before the current code changes. */
export const segundosRestantes = (ahora: number = Date.now()): number =>
  30 - (Math.floor(ahora / 1000) % 30);
