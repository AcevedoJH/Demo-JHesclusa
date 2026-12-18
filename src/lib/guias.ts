/**
 * Format of the GUIDES (Help articles that are also public tutorials).
 *
 * Each article is a list of plain-text paragraphs; some are painted specially so that a
 * person with no technical experience can find their way at a glance:
 *  - "## Title"                       → a subtitle (a "part" of the guide).
 *  - "1) … 2) … 3) …"                 → numbered steps, one per card.
 *  - "What you need: …"               → requirements box (before starting).
 *  - "Tip: …" / "Careful: …"          → green note (help) or amber note (caution).
 *    (in Spanish: "Qué necesitas:", "Consejo:", "Ojo:")
 *  - inside any text: "**bold**" for the name of a button or field, and
 *    "[text](https://…)" or "[text](/route)" for a link (only https or internal routes: never HTML).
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

/** A paragraph with "1) … 2) … 3) …" is split into steps; if it is not one, it returns `null`. */
export function pasosDe(parrafo: string): string[] | null {
  if (!/^1\)\s/.test(parrafo)) return null;
  const pasos = parrafo
    .split(/\s(?=\d{1,2}\)\s)/)
    .map((x) => x.replace(/^\d{1,2}\)\s*/, "").trim())
    .filter(Boolean);
  return pasos.length >= 2 ? pasos : null;
}

/** A subtitle "Parte 1 · …", "Part 2 · …", "Opción A · …" or "Option B · …" opens a dropdown with what follows it. */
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

/** Splits a text into pieces: normal, **bold** and links `[text](https://…)` / `[text](/route)`. */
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
