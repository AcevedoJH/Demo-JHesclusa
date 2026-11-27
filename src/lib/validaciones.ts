/**
 * Validaciones sencillas de formularios (solo comprueban el FORMATO en el navegador).
 * Importante: el servidor repite siempre estas comprobaciones; las del navegador solo
 * sirven para avisar rápido al usuario.
 */

/** Longitud mínima de la contraseña (doc 20: política del NIST, sin reglas de composición). */
export const CLAVE_MINIMA = 12;

/** true si el texto tiene forma de correo (algo@algo.algo, sin espacios). */
export function correoValido(correo: string): boolean {
  return /^\S+@\S+\.\S+$/.test(correo.trim());
}

/** true si la contraseña tiene la longitud mínima. */
export function claveValida(clave: string): boolean {
  return clave.length >= CLAVE_MINIMA;
}

/** Normaliza un código de invitación: sin espacios y en mayúsculas (JAH-XXXX-XXXX). */
export function normalizarCodigo(codigo: string): string {
  return codigo.trim().toUpperCase();
}
