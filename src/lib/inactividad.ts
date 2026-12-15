/**
 * Minutos de inactividad tras los que se cierra la sesión (Preferencias → Seguridad; `null` = nunca). Estado de módulo
 * con suscripción, como `zonaHoraria.ts`: `PanelLayout` lo carga al entrar y la pantalla de Preferencias lo cambia.
 */
let minutos: number | null = null;
const oyentes = new Set<() => void>();

export function fijarInactividad(nuevos: number | null): void {
  if (nuevos === minutos) return;
  minutos = nuevos;
  oyentes.forEach((f) => f());
}
export const inactividadActual = (): number | null => minutos;
export function suscribirInactividad(f: () => void): () => void {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}

/** Clave (localStorage) con el instante de la última actividad: así todas las pestañas abiertas comparten el reloj. */
export const CLAVE_ACTIVIDAD = "jah-ultima-actividad";
/** Clave (sessionStorage) con el motivo de la última salida automática, para decirlo en el acceso. */
export const CLAVE_MOTIVO_SALIDA = "jah-motivo-salida";
/** Segundos de aviso antes de cerrar la sesión. */
export const SEGUNDOS_AVISO_INACTIVIDAD = 60;
