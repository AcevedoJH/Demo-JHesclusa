/**
 * Expiry of the Instagram token (the one that lives in the MCP server, not in the panel). Meta's long-lived
 * tokens last about 60 days from issue; the panel only knows the ISSUE DATE the owner
 * records (column `token_externo_emitido_en`) and warns before it expires.
 */
export const VIDA_TOKEN_DIAS = 60;

/** Validity periods the interface offers (days) and the maximum accepted if the person types another. */
export const MAX_VIGENCIA_TOKEN_DIAS = 3650;

/** Is it a valid validity period (an integer between 1 and 3650 days)? */
export function vigenciaValida(dias: number): boolean {
  return Number.isInteger(dias) && dias >= 1 && dias <= MAX_VIGENCIA_TOKEN_DIAS;
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Is it a YYYY-MM-DD date that really exists? */
export function fechaEmisionValida(valor: string): boolean {
  if (!FECHA.test(valor)) return false;
  const d = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

/**
 * Days left on the token (0 = expires today or already expired), or null if there is no valid date.
 * Pure function: it receives "now" so it can be tested.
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

/** Warning lead times offered (days before expiry): 3, 7, 14 or 30 (a month). */
export const ANTELACIONES_AVISO = [3, 7, 14, 30] as const;

export function antelacionValida(dias: number): boolean {
  return (ANTELACIONES_AVISO as readonly number[]).includes(dias);
}

/** Is it a real YYYY-MM-DD date and not in the future (with a day's margin for the time zone)? */
export function fechaEmisionRazonable(f: string): boolean {
  return fechaEmisionValida(f) && Date.parse(`${f}T00:00:00Z`) <= Date.now() + 86_400_000;
}
