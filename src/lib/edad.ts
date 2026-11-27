/**
 * Cálculo de la edad a partir de la fecha de nacimiento (doc 11, sección 3).
 * La edad NO se pide al usuario: se calcula de la fecha. Son funciones puras
 * (reciben «hoy» como parámetro) para poder probarlas con cualquier fecha.
 */

/** Edad mínima para registrarse (decisión del titular, 2026-11-27). */
export const EDAD_MINIMA = 18;

/**
 * Devuelve los años cumplidos en la fecha `hoy`, o null si la fecha no es válida
 * (formato distinto de AAAA-MM-DD, fecha inexistente o futura).
 */
export function calcularEdad(fechaNacimiento: string, hoy: Date = new Date()): number | null {
  // Solo se acepta el formato exacto que da <input type="date">: AAAA-MM-DD.
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaNacimiento);
  if (!partes) return null;
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);

  // Se construye la fecha y se comprueba que no se «corrigió» sola (p. ej. 31 de febrero).
  const nacimiento = new Date(anio, mes - 1, dia);
  const existe =
    nacimiento.getFullYear() === anio &&
    nacimiento.getMonth() === mes - 1 &&
    nacimiento.getDate() === dia;
  if (!existe) return null;

  // Una fecha de nacimiento futura no es válida.
  if (nacimiento.getTime() > hoy.getTime()) return null;

  let edad = hoy.getFullYear() - anio;
  // Si todavía no ha llegado el cumpleaños de este año, aún no ha cumplido ese año.
  const aunSinCumplir =
    hoy.getMonth() < mes - 1 || (hoy.getMonth() === mes - 1 && hoy.getDate() < dia);
  if (aunSinCumplir) edad -= 1;
  return edad;
}

/** true si la fecha es válida y la persona tiene 18 años o más. */
export function esMayorDeEdad(fechaNacimiento: string, hoy: Date = new Date()): boolean {
  const edad = calcularEdad(fechaNacimiento, hoy);
  return edad !== null && edad >= EDAD_MINIMA;
}

/** Fecha de hoy en formato AAAA-MM-DD (útil como límite máximo del campo de fecha). */
export function hoyIso(hoy: Date = new Date()): string {
  const mes = String(hoy.getMonth() + 1).padStart(2, "0");
  const dia = String(hoy.getDate()).padStart(2, "0");
  return `${hoy.getFullYear()}-${mes}-${dia}`;
}
