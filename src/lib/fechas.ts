/**
 * Fechas sin hora («AAAA-MM-DD») en la zona horaria elegida por la persona (por defecto, Madrid), para los campos de calendario.
 */
import { zonaActual } from "./zonaHoraria";

/** Fecha (AAAA-MM-DD) de un instante, en la zona del panel. */
export function fechaEnZona(fecha: Date): string {
  // El formato «en-CA» da justo AAAA-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: zonaActual() }).format(fecha);
}

/** Fecha (AAAA-MM-DD) que queda `dias` días después de `desde`. */
export function sumarDias(desde: Date, dias: number): string {
  return fechaEnZona(new Date(desde.getTime() + dias * 86_400_000));
}
