/**
 * Caducidad del token de Instagram (el que vive en el servidor MCP, no en el panel). Los tokens de larga
 * duración de Meta valen unos 60 días desde que se emiten; el panel solo sabe la FECHA DE EMISIÓN que el
 * titular le anota (columna `token_externo_emitido_en`) y avisa antes de que caduque.
 */
export const VIDA_TOKEN_DIAS = 60;

/** Vigencias que ofrece la interfaz (días) y el máximo que se admite si la persona escribe otra. */
export const MAX_VIGENCIA_TOKEN_DIAS = 3650;

/** ¿Es una vigencia válida (entero entre 1 y 3650 días)? */
export function vigenciaValida(dias: number): boolean {
  return Number.isInteger(dias) && dias >= 1 && dias <= MAX_VIGENCIA_TOKEN_DIAS;
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** ¿Es una fecha AAAA-MM-DD que existe de verdad? */
export function fechaEmisionValida(valor: string): boolean {
  if (!FECHA.test(valor)) return false;
  const d = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

/**
 * Días que le quedan al token (0 = caduca hoy o ya caducó), o null si no hay una fecha válida.
 * Función pura: recibe «ahora» para poder probarla.
 */
export function diasRestantesToken(
  emitidoEn: string | null | undefined,
  ahora = Date.now(),
  vigenciaDias: number = VIDA_TOKEN_DIAS,
): number | null {
  if (!emitidoEn || !fechaEmisionValida(emitidoEn)) return null;
  const transcurridos = Math.floor((ahora - Date.parse(`${emitidoEn}T00:00:00Z`)) / 86_400_000);
  return Math.max(0, vigenciaDias - transcurridos);
}

/** Antelaciones de aviso que se ofrecen (días antes de caducar): 3, 7, 14 o 30 (un mes). */
export const ANTELACIONES_AVISO = [3, 7, 14, 30] as const;

export function antelacionValida(dias: number): boolean {
  return (ANTELACIONES_AVISO as readonly number[]).includes(dias);
}

/** ¿Una fecha AAAA-MM-DD real y no futura (con un día de margen por la zona horaria)? */
export function fechaEmisionRazonable(f: string): boolean {
  return fechaEmisionValida(f) && Date.parse(`${f}T00:00:00Z`) <= Date.now() + 86_400_000;
}
