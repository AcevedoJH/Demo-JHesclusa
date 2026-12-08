/**
 * Las dos piezas de una invitación (doc 23 §2.1) y cómo se guardan:
 *
 *  - ENLACE: un token aleatorio de 256 bits. Va por correo. En la base de datos solo se guarda su HASH (SHA-256):
 *    el token ya es aleatorio y largo, así que un hash simple basta (no se puede adivinar ni probar).
 *  - CÓDIGO: `JAH-XXXX-XXXX` (8 caracteres de un alfabeto sin confusiones, ~39 bits). Lo ve el titular UNA vez y lo
 *    entrega por OTRO canal. Es corto y por eso adivinable por fuerza bruta si se filtra la base de datos: se guarda
 *    como un HMAC con clave (que no está en la base de datos) y atado a la invitación; además, 5 fallos la bloquean.
 *
 * Funciones puras: no tocan la base de datos (así se prueban con facilidad).
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/** 31 caracteres sin 0/O ni 1/I/L, para que se pueda dictar por teléfono sin confusiones (~5 bits cada uno). */
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Token del enlace: 256 bits en base64url (sin `+`, `/` ni `=`, apto para una URL). */
export const generarToken = (): string => randomBytes(32).toString("base64url");

/** Hash del token (lo único que se guarda). */
export const hashToken = (token: string): string =>
  createHash("sha256").update("jah:invitacion-token:v1:").update(token).digest("hex");

/** Código legible `JAH-XXXX-XXXX`, con aleatoriedad criptográfica (`randomInt` no tiene sesgo de módulo). */
export function generarCodigo(): string {
  const trozo = () =>
    Array.from({ length: 4 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");
  return `JAH-${trozo()}-${trozo()}`;
}

/**
 * Forma canónica de lo que escribe la persona: mayúsculas y sin espacios ni guiones, y sin el prefijo `JAH`.
 * Así «jah-abcd-efgh», «JAH ABCD EFGH» y «abcdefgh» son el mismo código.
 */
export function normalizarCodigo(texto: string): string {
  const limpio = texto.toUpperCase().replace(/[\s-]+/g, "");
  return limpio.startsWith("JAH") ? limpio.slice(3) : limpio;
}

/** HMAC del código, atado a SU invitación (copiarlo a otra fila no serviría). */
export function hmacCodigo(claveSello: Buffer, idInvitacion: string, codigo: string): string {
  return createHmac("sha256", claveSello)
    .update(`jah:invitacion-codigo:v1:${idInvitacion}:`)
    .update(normalizarCodigo(codigo))
    .digest("hex");
}

/** Comparación en tiempo constante de dos huellas hexadecimales (no revela en qué posición difieren). */
export function huellasIguales(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}
