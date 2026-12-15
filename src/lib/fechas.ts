/**
 * Fechas sin hora («AAAA-MM-DD») en la zona horaria elegida por la persona (por defecto, Madrid), para los campos de calendario.
 */
import { zonaActual } from "./zonaHoraria";

/** Fecha (AAAA-MM-DD) de un instante, en la zona del panel. */
export function fechaEnZona(fecha: Date): string {
  // El formato «en-CA» da justo AAAA-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: zonaActual() }).format(fecha);
}

/**
 * Días enteros que faltan desde hoy (en la zona del panel) hasta una fecha AAAA-MM-DD: 0 = es hoy; una fecha ya
 * pasada da 0 (no hay días negativos que enseñar).
 */
export function diasHasta(fecha: string, ahora: Date): number {
  const dia = (f: string) => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
  return Math.max(0, Math.round((dia(fecha) - dia(fechaEnZona(ahora))) / 86_400_000));
}

/** Fecha (AAAA-MM-DD) que queda `dias` días después de `desde`. */
export function sumarDias(desde: Date, dias: number): string {
  return fechaEnZona(new Date(desde.getTime() + dias * 86_400_000));
}
