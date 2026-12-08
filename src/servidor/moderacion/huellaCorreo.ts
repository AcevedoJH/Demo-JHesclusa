/**
 * Huella (hash) de un correo para la lista de correos bloqueados y el historial de medidas (doc 11 §7).
 *
 * ¿Por qué un HMAC con clave y no un SHA-256 a secas? Un correo es fácil de adivinar: con un hash simple, quien
 * robase la base de datos podría probar millones de correos conocidos y reconocer a quién bloqueamos. Con una clave
 * secreta (que NO está en la base de datos) esa prueba es imposible. La clave se deriva de la del sello del
 * servicio con una «etiqueta de dominio», para que no sirva para nada más y nada más la use por casualidad.
 */
import { createHmac } from "node:crypto";

/** Deja el correo en su forma canónica: sin espacios y en minúsculas (así «Ana@X.com» y «ana@x.com» son lo mismo). */
export const normalizarCorreo = (correo: string): string => correo.trim().toLowerCase();

export function huellaCorreo(claveSello: Buffer, correo: string): string {
  return createHmac("sha256", claveSello)
    .update("jah:correo-bloqueado:v1:")
    .update(normalizarCorreo(correo))
    .digest("hex");
}
