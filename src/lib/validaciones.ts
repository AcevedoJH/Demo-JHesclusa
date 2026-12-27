/**
 * Simple form validations (they only check the FORMAT in the browser).
 * Important: the server always repeats these checks; the browser ones only
 * serve to warn the user quickly.
 */

/** Minimum password length. */
export const CLAVE_MINIMA = 12;

/** true if the text has the shape of an email (something@something.something, no spaces). */
export function correoValido(correo: string): boolean {
  return /^\S+@\S+\.\S+$/.test(correo.trim());
}

/** Maximum length the server accepts. */
export const CLAVE_MAXIMA = 128;

/**
 * What a password meets. MANDATORY: 12 to 128 characters, with at least one UPPERCASE letter, one lowercase letter,
 * one number and one SYMBOL. The server ALWAYS repeats these checks.
 */
export interface EvaluacionClave {
  largo: boolean;
  maximo: boolean;
  mayuscula: boolean;
  minuscula: boolean;
  simbolo: boolean;
  numero: boolean;
}

export function evaluarClave(clave: string): EvaluacionClave {
  return {
    largo: clave.length >= CLAVE_MINIMA,
    maximo: clave.length <= CLAVE_MAXIMA,
    mayuscula: /\p{Lu}/u.test(clave),
    minuscula: /\p{Ll}/u.test(clave),
    simbolo: /[^\p{L}\d\s]/u.test(clave),
    numero: /\d/.test(clave),
  };
}

/** Does it meet EVERYTHING mandatory? */
export function cumplePoliticaClave(clave: string): boolean {
  const e = evaluarClave(clave);
  return e.largo && e.maximo && e.mayuscula && e.minuscula && e.simbolo && e.numero;
}

/**
 * The text that explains what fails: if ONE thing fails it says which; if several fail, the general notice with
 * everything required. `null` = the password is valid.
 */
export function errorDeClave(
  clave: string,
):
  | "pwErrShort"
  | "pwErrLong"
  | "pwErrUpper"
  | "pwErrLower"
  | "pwErrSymbol"
  | "pwErrDigit"
  | "pwErrSeveral"
  | null {
  const e = evaluarClave(clave);
  const fallos = [
    !e.largo && "pwErrShort",
    !e.maximo && "pwErrLong",
    !e.mayuscula && "pwErrUpper",
    !e.minuscula && "pwErrLower",
    !e.simbolo && "pwErrSymbol",
    !e.numero && "pwErrDigit",
  ].filter(Boolean) as (
    "pwErrShort" | "pwErrLong" | "pwErrUpper" | "pwErrLower" | "pwErrSymbol" | "pwErrDigit"
  )[];
  if (fallos.length === 0) return null;
  return fallos.length === 1 ? fallos[0]! : "pwErrSeveral";
}

/** true if the password meets the whole policy (the name is kept for compatibility). */
export function claveValida(clave: string): boolean {
  return cumplePoliticaClave(clave);
}

/** Normalises an invitation code: without spaces and uppercase (JAH-XXXX-XXXX). */
export function normalizarCodigo(codigo: string): string {
  return codigo.trim().toUpperCase();
}
