/**
 * Simple form validations (they only check the FORMAT in the browser).
 * Important: the server always repeats these checks; the browser ones only
 * serve to warn the user quickly.
 */

/** Minimum password length (NIST policy, no composition rules). */
export const CLAVE_MINIMA = 12;

/** true if the text has the shape of an email (something@something.something, no spaces). */
export function correoValido(correo: string): boolean {
  return /^\S+@\S+\.\S+$/.test(correo.trim());
}

/** true if the password has the minimum length. */
export function claveValida(clave: string): boolean {
  return clave.length >= CLAVE_MINIMA;
}

/** Normalises an invitation code: without spaces and uppercase (JAH-XXXX-XXXX). */
export function normalizarCodigo(codigo: string): string {
  return codigo.trim().toUpperCase();
}
