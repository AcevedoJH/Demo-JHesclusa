/**
 * Caducidad del token de Instagram (el que vive en el servidor MCP, no en el panel). Los tokens de larga
 * duración de Meta valen unos 60 días desde que se emiten; el panel solo sabe la FECHA DE EMISIÓN que el
 * titular le anota (columna `token_externo_emitido_en`) y avisa antes de que caduque.
 */
export const VIDA_TOKEN_DIAS = 60;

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
): number | null {
  if (!emitidoEn || !fechaEmisionValida(emitidoEn)) return null;
  const transcurridos = Math.floor((ahora - Date.parse(`${emitidoEn}T00:00:00Z`)) / 86_400_000);
  return Math.max(0, VIDA_TOKEN_DIAS - transcurridos);
}
