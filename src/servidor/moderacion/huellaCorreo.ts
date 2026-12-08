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

/**
 * Forma canónica PARA LA HUELLA: además de minúsculas, colapsa los alias que apuntan a la misma bandeja, para que
 * quien fue bloqueado no vuelva a registrarse con `ana+2@x.com` o `a.na@gmail.com` (evasión básica, doc 11 §12.4):
 *  - `+etiqueta` se quita en cualquier dominio (lo admiten casi todos los proveedores);
 *  - los puntos de la parte local se ignoran SOLO en Gmail (en otros dominios sí distinguen);
 *  - `googlemail.com` y `gmail.com` son lo mismo.
 * Solo se usa para la huella: la confirmación del correo al bloquear o borrar sigue comparando el correo tal cual.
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
