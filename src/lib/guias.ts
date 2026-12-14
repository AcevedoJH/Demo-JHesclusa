/**
 * Formato de las GUÍAS (artículos de la Ayuda que también son tutoriales públicos, doc 35).
 *
 * Cada artículo es una lista de párrafos de texto plano; algunos se pintan de forma especial para que una
 * persona sin experiencia técnica se oriente de un vistazo:
 *  - «## Título»                      → un subtítulo (una «parte» de la guía).
 *  - «1) … 2) … 3) …»                 → pasos numerados, uno por tarjeta.
 *  - «Qué necesitas: …»               → caja de requisitos (antes de empezar).
 *  - «Consejo: …» / «Ojo: …»          → nota verde (ayuda) o ámbar (cuidado).
 *    (en inglés: «What you need:», «Tip:», «Careful:»)
 *  - dentro de cualquier texto: «**negrita**» para el nombre de un botón o de un campo, y
 *    «[texto](https://…)» o «[texto](/ruta)» para un enlace (solo https o rutas internas: nunca HTML).
 */

export type TipoNota = "necesitas" | "consejo" | "ojo";

export type BloqueGuia =
  | { tipo: "texto"; texto: string }
  | { tipo: "titulo"; texto: string }
  | { tipo: "pasos"; pasos: string[] }
  | { tipo: "nota"; nota: TipoNota; etiqueta: string; texto: string };

const NOTAS: { patron: RegExp; nota: TipoNota }[] = [
  { patron: /^(Qué necesitas|What you need):\s*/, nota: "necesitas" },
  { patron: /^(Consejo|Tip):\s*/, nota: "consejo" },
  { patron: /^(Ojo|Careful):\s*/, nota: "ojo" },
];

/** Un párrafo con «1) … 2) … 3) …» se parte en pasos; si no lo es, devuelve `null`. */
export function pasosDe(parrafo: string): string[] | null {
  if (!/^1\)\s/.test(parrafo)) return null;
  const pasos = parrafo
    .split(/\s(?=\d{1,2}\)\s)/)
    .map((x) => x.replace(/^\d{1,2}\)\s*/, "").trim())
    .filter(Boolean);
  return pasos.length >= 2 ? pasos : null;
}

/** Un subtítulo «Parte 1 · …», «Part 2 · …», «Opción A · …» u «Option B · …» abre un desplegable con lo que le sigue. */
export function esParte(titulo: string): boolean {
  return /^(Parte|Part|Opción|Option)\s+[\dA-Z]+\s·/.test(titulo);
}

export function bloquesDe(parrafos: readonly string[]): BloqueGuia[] {
  return parrafos.map((p): BloqueGuia => {
    if (p.startsWith("## ")) return { tipo: "titulo", texto: p.slice(3).trim() };
    const pasos = pasosDe(p);
    if (pasos) return { tipo: "pasos", pasos };
    for (const { patron, nota } of NOTAS) {
      const m = patron.exec(p);
      if (m) return { tipo: "nota", nota, etiqueta: m[1] ?? "", texto: p.slice(m[0].length) };
    }
    return { tipo: "texto", texto: p };
  });
}

export type TrozoInline =
  | { tipo: "texto"; texto: string }
  | { tipo: "negrita"; texto: string }
  | { tipo: "enlace"; texto: string; href: string; externo: boolean };

/** Parte un texto en trozos: normal, **negrita** y enlaces `[texto](https://…)` / `[texto](/ruta)`. */
export function trozosDe(texto: string): TrozoInline[] {
  const partes = texto.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\((?:https:\/\/|\/)[^)\s]*\))/g);
  const trozos: TrozoInline[] = [];
  for (const parte of partes) {
    if (!parte) continue;
    const negrita = /^\*\*([^*]+)\*\*$/.exec(parte);
    if (negrita) {
      trozos.push({ tipo: "negrita", texto: negrita[1] ?? "" });
      continue;
    }
    const enlace = /^\[([^\]]+)\]\(((?:https:\/\/|\/)[^)\s]*)\)$/.exec(parte);
    if (enlace) {
      const href = enlace[2] ?? "";
      trozos.push({
        tipo: "enlace",
        texto: enlace[1] ?? "",
        href,
        externo: href.startsWith("https://"),
      });
      continue;
    }
    trozos.push({ tipo: "texto", texto: parte });
  }
  return trozos;
}
