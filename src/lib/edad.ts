/**
 * Age calculation from the date of birth.
 * The age is NOT asked of the user: it is computed from the date. They are pure functions
 * (they receive "today" as a parameter) so they can be tested with any date.
 */

/** Minimum age to sign up (owner's decision). */
export const EDAD_MINIMA = 18;

/**
 * Returns the completed years on date `hoy`, or null if the date is not valid
 * (format other than YYYY-MM-DD, nonexistent or future date).
 */
export function calcularEdad(fechaNacimiento: string, hoy: Date = new Date()): number | null {
  // Only the exact format given by <input type="date"> is accepted: YYYY-MM-DD.
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaNacimiento);
  if (!partes) return null;
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);

  // The date is built and checked that it was not "corrected" by itself (e.g. 31 February).
  const nacimiento = new Date(anio, mes - 1, dia);
  const existe =
    nacimiento.getFullYear() === anio &&
    nacimiento.getMonth() === mes - 1 &&
    nacimiento.getDate() === dia;
  if (!existe) return null;

  // A future date of birth is not valid.
  if (nacimiento.getTime() > hoy.getTime()) return null;

  let edad = hoy.getFullYear() - anio;
  // If this year's birthday has not come yet, they have not completed that year.
  const aunSinCumplir =
    hoy.getMonth() < mes - 1 || (hoy.getMonth() === mes - 1 && hoy.getDate() < dia);
  if (aunSinCumplir) edad -= 1;
  return edad;
}

/** true if the date is valid and the person is 18 or older. */
export function esMayorDeEdad(fechaNacimiento: string, hoy: Date = new Date()): boolean {
  const edad = calcularEdad(fechaNacimiento, hoy);
  return edad !== null && edad >= EDAD_MINIMA;
}

/** Today's date in YYYY-MM-DD format (useful as the maximum limit of the date field). */
export function hoyIso(hoy: Date = new Date()): string {
  const mes = String(hoy.getMonth() + 1).padStart(2, "0");
  const dia = String(hoy.getDate()).padStart(2, "0");
  return `${hoy.getFullYear()}-${mes}-${dia}`;
}
