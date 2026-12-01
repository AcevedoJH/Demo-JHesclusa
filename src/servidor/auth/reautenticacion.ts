/**
 * Reautenticación reciente (doc 15 §1, doc 20): para acciones delicadas (dar de alta un servidor con direcciones
 * internas y tokens) no basta con tener la sesión abierta: la persona vuelve a escribir su contraseña y, durante
 * unos minutos, esa sesión cuenta como «recién confirmada».
 *
 * Se guarda en MEMORIA del proceso, atada al token de la sesión: si el panel se reinicia, simplemente se vuelve a
 * pedir la contraseña. No es un dato que deba sobrevivir ni guardarse en la base de datos.
 */
export const VENTANA_REAUTENTICACION_MS = 5 * 60_000;
const MAX_MARCAS = 5_000;

const marcas = new Map<string, number>();

/** Anota que esta sesión acaba de confirmar su contraseña. */
export function marcarReautenticada(tokenSesion: string, ahora: number = Date.now()): void {
  if (marcas.size >= MAX_MARCAS) {
    for (const [k, t] of marcas) if (ahora - t > VENTANA_REAUTENTICACION_MS) marcas.delete(k);
    if (marcas.size >= MAX_MARCAS) marcas.clear(); // tope de seguridad: peor caso, se vuelve a pedir
  }
  marcas.set(tokenSesion, ahora);
}

/** ¿Confirmó su contraseña hace menos de la ventana? */
export function reautenticadaReciente(tokenSesion: string, ahora: number = Date.now()): boolean {
  const t = marcas.get(tokenSesion);
  return t !== undefined && ahora - t <= VENTANA_REAUTENTICACION_MS;
}

/** Olvida la marca (al cerrar la sesión o gastarla en una acción). */
export function olvidarReautenticacion(tokenSesion: string): void {
  marcas.delete(tokenSesion);
}
