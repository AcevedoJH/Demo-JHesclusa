/**
 * Age of majority by SELF-DECLARATION: the person gives their date of birth and declares being 18 or
 * over. Identity documents are never requested nor stored. Pure function (it is given "today" so it can be tested).
 */
export const EDAD_MINIMA = 18;

/** `YYYY-MM-DD` that really exists (2000-02-31 is not accepted) and is not in the future; otherwise `null`. */
export function fechaNacimientoValida(
  texto: string,
  hoy: Date,
): { a: number; m: number; d: number } | null {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!r) return null;
  const [a, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null;
  if (a < 1900 || f.getTime() > hoy.getTime()) return null;
  return { a, m, d };
}

/** Completed years as of today (UTC). */
export function edadCumplida(f: { a: number; m: number; d: number }, hoy: Date): number {
  let edad = hoy.getUTCFullYear() - f.a;
  const antesDelCumple =
    hoy.getUTCMonth() + 1 < f.m || (hoy.getUTCMonth() + 1 === f.m && hoy.getUTCDate() < f.d);
  if (antesDelCumple) edad -= 1;
  return edad;
}
