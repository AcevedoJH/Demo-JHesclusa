/**
 * Help search. It works like this:
 *  - Accents and capitals are removed ("Contraseña" = "contrasena").
 *  - The query is split into words and ALL of them must appear in the article (in the title, the
 *    keywords, the summary or the text), also as the start of another word: "clau" finds
 *    "Claude".
 *  - They are sorted by relevance: title (3) › keywords (2) › summary (1.5) › text (1).
 *  - Administration articles are only considered if the person has the permission: the
 *    others do not exist for them (neither in the list nor in searches).
 */
import type { ArticuloAyuda } from "@/contenido/ayuda";
import type { Usuario } from "@/datos/tipos";
import { cumple } from "@/lib/permisos";

/** Lowercase and without accents. */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Articles this person can see. */
export function articulosVisibles(
  articulos: readonly ArticuloAyuda[],
  usuario: Usuario,
): ArticuloAyuda[] {
  return articulos.filter((a) => !a.requiere || cumple(usuario, a.requiere));
}

/** Points of an article for a word (0 = does not appear). */
function puntos(a: ArticuloAyuda, idioma: "es" | "en", palabra: string): number {
  const dentro = (texto: string) => normalizar(texto).includes(palabra);
  if (dentro(a.titulo[idioma]) || dentro(a.titulo[idioma === "es" ? "en" : "es"])) return 3;
  if (dentro(a.palabras)) return 2;
  if (dentro(a.resumen[idioma])) return 1.5;
  if (a.cuerpo[idioma].some(dentro)) return 1;
  return 0;
}

/** Searches the help. Without a query it returns all, in their order. */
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
      // All words must appear.
      return { a, orden, total: cada.every((x) => x > 0) ? cada.reduce((s, x) => s + x, 0) : 0 };
    })
    .filter((r) => r.total > 0)
    .sort((x, y) => y.total - x.total || x.orden - y.orden)
    .map((r) => r.a);
}
