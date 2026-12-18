/**
 * Recent re-authentication: for delicate actions (registering a server with internal addresses and tokens)
 * having an open session is not enough: the person types their password again and, for a few minutes,
 * that session counts as "freshly confirmed".
 *
 * It is kept in the process MEMORY, tied to the session token: if the panel restarts, the password is simply
 * asked for again. It is not data that should survive or be stored in the database.
 */
export const VENTANA_REAUTENTICACION_MS = 5 * 60_000;
const MAX_MARCAS = 5_000;

const marcas = new Map<string, number>();

/** Records that this session has just confirmed its password. */
export function marcarReautenticada(tokenSesion: string, ahora: number = Date.now()): void {
  if (marcas.size >= MAX_MARCAS) {
    for (const [k, t] of marcas) if (ahora - t > VENTANA_REAUTENTICACION_MS) marcas.delete(k);
    if (marcas.size >= MAX_MARCAS) marcas.clear(); // safety cap: worst case, the password is asked for again
  }
  marcas.set(tokenSesion, ahora);
}

/** Did it confirm its password less than one window ago? */
export function reautenticadaReciente(tokenSesion: string, ahora: number = Date.now()): boolean {
  const t = marcas.get(tokenSesion);
  return t !== undefined && ahora - t <= VENTANA_REAUTENTICACION_MS;
}

/** Forgets the mark (when the session is closed or the mark is spent on an action). */
export function olvidarReautenticacion(tokenSesion: string): void {
  marcas.delete(tokenSesion);
}
