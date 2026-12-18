/**
 * Minutes of inactivity after which the session is closed (Preferences → Security; `null` = never). Module state
 * with subscription, like `zonaHoraria.ts`: `PanelLayout` loads it on entering and the Preferences screen changes it.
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

/** Key (localStorage) with the instant of the last activity: this way all open tabs share the clock. */
export const CLAVE_ACTIVIDAD = "jah-ultima-actividad";
/** Key (sessionStorage) with the reason for the last automatic sign-out, to say so on the sign-in screen. */
export const CLAVE_MOTIVO_SALIDA = "jah-motivo-salida";
/** Seconds of warning before the session is closed. */
export const SEGUNDOS_AVISO_INACTIVIDAD = 60;
