/**
 * Cifrado autenticado AES-256-GCM (ADR-010). Funciones puras: reciben la clave por parámetro.
 *
 * Formato del texto cifrado: `v1.<iv>.<datos>.<etiqueta>` (cada parte en base64url).
 *  - `iv`: 12 bytes ALEATORIOS distintos en cada cifrado (nunca se reutilizan con la misma clave).
 *  - `etiqueta` (tag): 16 bytes que garantizan que nadie ha modificado el texto cifrado.
 *  - `v1`: versión del formato, para poder cambiarlo en el futuro sin romper lo guardado.
 *
 * `contexto` (datos asociados, «AAD»): un texto que NO se guarda cifrado pero SÍ debe coincidir al
 * descifrar. Sirve para atar un valor a su sitio (p. ej. `servidor:ID`): si alguien copia el valor
 * cifrado de una fila a otra, el descifrado falla.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const LONGITUD_CLAVE = 32; // AES-256
const LONGITUD_IV = 12; // el tamaño recomendado para GCM
const VERSION = "v1";

/** Genera una clave aleatoria de 32 bytes (criptográficamente segura). */
export function generarClave(): Buffer {
  return randomBytes(LONGITUD_CLAVE);
}

/** Convierte una clave en base64 (como se guarda en el entorno) en bytes, comprobando su longitud. */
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
    // Mensaje genérico a propósito: no revelar si falló la clave, el contexto o la integridad.
    throw new Error("No se pudo descifrar (clave, contexto o datos no válidos)");
  }
}
