/**
 * Dates without time ("YYYY-MM-DD") in the time zone chosen by the person (Madrid by default), for the calendar fields.
 */
import { zonaActual } from "./zonaHoraria";

/** Date (YYYY-MM-DD) of an instant, in the panel's zone. */
export function fechaEnZona(fecha: Date): string {
  // The "en-CA" format gives exactly YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: zonaActual() }).format(fecha);
}

/**
 * Whole days remaining from today (in the panel's zone) to a YYYY-MM-DD date: 0 = today; a date already
 * past gives 0 (there are no negative days to show).
 */
export function diasHasta(fecha: string, ahora: Date): number {
  const dia = (f: string) => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
  return Math.max(0, Math.round((dia(fecha) - dia(fechaEnZona(ahora))) / 86_400_000));
}

/** Date (YYYY-MM-DD) that is `dias` days after `desde`. */
export function sumarDias(desde: Date, dias: number): string {
  return fechaEnZona(new Date(desde.getTime() + dias * 86_400_000));
}
