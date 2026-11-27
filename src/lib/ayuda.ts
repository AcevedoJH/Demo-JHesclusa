/**
 * Buscador de la ayuda. Funciona así:
 *  - Se quitan tildes y mayúsculas («Contraseña» = «contrasena»).
 *  - La consulta se parte en palabras y TODAS tienen que aparecer en el artículo (en el título, las
 *    palabras clave, el resumen o el texto), también como comienzo de otra palabra: «clau» encuentra
 *    «Claude».
 *  - Se ordenan por relevancia: título (3) › palabras clave (2) › resumen (1,5) › texto (1).
 *  - Los artículos de administración solo se tienen en cuenta si la persona tiene el permiso: los
 *    demás no existen para ella (ni en la lista ni en las búsquedas).
 */
import type { ArticuloAyuda } from "@/contenido/ayuda";
import type { Usuario } from "@/datos/tipos";
import { cumple } from "@/lib/permisos";

/** Minúsculas y sin tildes. */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Artículos que esta persona puede ver. */
export function articulosVisibles(
  articulos: readonly ArticuloAyuda[],
  usuario: Usuario,
): ArticuloAyuda[] {
  return articulos.filter((a) => !a.requiere || cumple(usuario, a.requiere));
}

/** Puntos de un artículo para una palabra (0 = no aparece). */
function puntos(a: ArticuloAyuda, idioma: "es" | "en", palabra: string): number {
  const dentro = (texto: string) => normalizar(texto).includes(palabra);
  if (dentro(a.titulo[idioma]) || dentro(a.titulo[idioma === "es" ? "en" : "es"])) return 3;
  if (dentro(a.palabras)) return 2;
  if (dentro(a.resumen[idioma])) return 1.5;
  if (a.cuerpo[idioma].some(dentro)) return 1;
  return 0;
}

/** Busca en la ayuda. Sin consulta devuelve todos, en su orden. */
export function buscarAyuda(
  articulos: readonly ArticuloAyuda[],
  consulta: string,
  idioma: "es" | "en",
): ArticuloAyuda[] {
  const palabras = normalizar(consulta).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [...articulos];
  return articulos
    .map((a, orden) => {
      const cada = palabras.map((p) => puntos(a, idioma, p));
      // Todas las palabras deben aparecer.
      return { a, orden, total: cada.every((x) => x > 0) ? cada.reduce((s, x) => s + x, 0) : 0 };
    })
    .filter((r) => r.total > 0)
    .sort((x, y) => y.total - x.total || x.orden - y.orden)
    .map((r) => r.a);
}
