/**
 * Mayoría de edad por AUTODECLARACIÓN (doc 11 §3): la persona dice su fecha de nacimiento y declara tener 18 años o
 * más. Nunca se piden ni se guardan documentos de identidad. Función pura (se le pasa «hoy» para probarla).
 */
export const EDAD_MINIMA = 18;

/** `AAAA-MM-DD` que existe de verdad (no admite 2000-02-31) y no es del futuro; si no, `null`. */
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

/** Años cumplidos a día de hoy (UTC). */
export function edadCumplida(f: { a: number; m: number; d: number }, hoy: Date): number {
  let edad = hoy.getUTCFullYear() - f.a;
  const antesDelCumple =
    hoy.getUTCMonth() + 1 < f.m || (hoy.getUTCMonth() + 1 === f.m && hoy.getUTCDate() < f.d);
  if (antesDelCumple) edad -= 1;
  return edad;
}
