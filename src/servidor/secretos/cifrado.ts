/**
 * AES-256-GCM authenticated encryption. Pure functions: the key is passed in as a parameter.
 *
 * Ciphertext format: `v1.<iv>.<data>.<tag>` (each part in base64url).
 *  - `iv`: 12 RANDOM bytes, different for every encryption (never reused with the same key).
 *  - `tag`: 16 bytes that guarantee nobody has modified the ciphertext.
 *  - `v1`: format version, so the format can change in the future without breaking what is stored.
 *
 * `contexto` (associated data, "AAD"): a text that is NOT stored encrypted but MUST match when
 * decrypting. It binds a value to its place (e.g. `servidor:ID`): if someone copies the encrypted
 * value from one row to another, decryption fails.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const LONGITUD_CLAVE = 32; // AES-256
const LONGITUD_IV = 12; // the size recommended for GCM
const VERSION = "v1";

/** Generates a random 32-byte key (cryptographically secure). */
export function generarClave(): Buffer {
  return randomBytes(LONGITUD_CLAVE);
}

/** Converts a base64 key (as stored in the environment) into bytes, checking its length. */
export function claveDesdeBase64(base64: string): Buffer {
  const clave = Buffer.from(base64, "base64");
  if (clave.length !== LONGITUD_CLAVE) {
    throw new Error(`La clave debe tener ${LONGITUD_CLAVE} bytes (base64 de 44 caracteres)`);
  }
  return clave;
}

export function cifrar(clave: Buffer, texto: string, contexto = ""): string {
  if (clave.length !== LONGITUD_CLAVE) throw new Error("Clave de cifrado con longitud incorrecta");
  const iv = randomBytes(LONGITUD_IV);
  const cifrador = createCipheriv("aes-256-gcm", clave, iv);
  cifrador.setAAD(Buffer.from(contexto, "utf8"));
  const datos = Buffer.concat([cifrador.update(texto, "utf8"), cifrador.final()]);
  const etiqueta = cifrador.getAuthTag();
  return [VERSION, iv, datos, etiqueta]
    .map((p) => (typeof p === "string" ? p : p.toString("base64url")))
    .join(".");
}

export function descifrar(clave: Buffer, cifrado: string, contexto = ""): string {
  if (clave.length !== LONGITUD_CLAVE) throw new Error("Clave de cifrado con longitud incorrecta");
  const partes = cifrado.split(".");
  if (partes.length !== 4 || partes[0] !== VERSION)
    throw new Error("Texto cifrado con formato no válido");
  const [, iv, datos, etiqueta] = partes.map((p, i) =>
    i === 0 ? p : Buffer.from(p, "base64url"),
  ) as [string, Buffer, Buffer, Buffer];
  const descifrador = createDecipheriv("aes-256-gcm", clave, iv);
  descifrador.setAAD(Buffer.from(contexto, "utf8"));
  descifrador.setAuthTag(etiqueta);
  try {
    return Buffer.concat([descifrador.update(datos), descifrador.final()]).toString("utf8");
  } catch {
    // Generic message on purpose: do not reveal whether the key, the context or the integrity check failed.
    throw new Error("No se pudo descifrar (clave, contexto o datos no válidos)");
  }
}
