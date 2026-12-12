/**
 * «Volver tras entrar» (2026-12-12): desde la portada o un tutorial se puede enlazar a una pantalla del panel. Si la
 * persona no tiene sesión, va a `/login?volver=/ruta` y, al entrar, aterriza en esa pantalla (si no, en la bandeja).
 *
 * Solo se aceptan rutas INTERNAS (empiezan por «/», no por «//», sin «\», sin esquema) y nunca el propio acceso: así
 * `volver` no puede usarse para mandar a nadie a otro sitio (redirección abierta).
 */
const POR_DEFECTO = "/inbox";

export function rutaVolverSegura(valor: string | null | undefined): string {
  if (!valor || valor.length > 200) return POR_DEFECTO;
  if (!valor.startsWith("/") || valor.startsWith("//") || valor.includes("\\")) return POR_DEFECTO;
  if (/[\u0000-\u001f]/.test(valor)) return POR_DEFECTO;
  if (/^\/(login|register|forgot-password|reset-password)(\/|\?|$)/.test(valor)) return POR_DEFECTO;
  return valor;
}

/** Destino tras entrar, leído de la dirección actual (solo en el navegador). */
export function destinoTrasLogin(): string {
  if (typeof window === "undefined") return POR_DEFECTO;
  return rutaVolverSegura(new URLSearchParams(window.location.search).get("volver"));
}

/** Enlace a una pantalla del panel: directo si hay sesión; si no, pasa por el acceso y vuelve. */
export function enlaceAlPanel(ruta: string, autenticado: boolean): string {
  return autenticado ? ruta : `/login?volver=${encodeURIComponent(ruta)}`;
}
