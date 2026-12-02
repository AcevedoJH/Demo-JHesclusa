/**
 * Huella de la lista de herramientas de un servidor externo (BE-6, paso 6.4; la usa también la
 * reconfirmación del 6.6). Cubre nombre, descripción y esquema de entrada de CADA herramienta: si el
 * servidor cambia cualquiera de ellos, la huella cambia. Es independiente del orden en que las anuncie.
 */
import { createHash } from "node:crypto";

export interface HerramientaExterna {
  name: string;
  description?: string;
  inputSchema?: unknown;
}

/** JSON con las claves de los objetos ordenadas (forma estable). */
function estable(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(estable).join(",")}]`;
  if (valor !== null && typeof valor === "object") {
    const o = valor as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${estable(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(valor) ?? "null";
}

export function huellaHerramientas(herramientas: readonly HerramientaExterna[]): string {
  const filas = herramientas
    .map((h) => estable([h.name, h.description ?? "", h.inputSchema ?? null]))
    .sort();
  return createHash("sha256")
    .update(`v1\n${filas.join("\n")}`, "utf8")
    .digest("hex");
}

/** Huella de UNA herramienta (su descripción y su esquema; el nombre es la clave). */
function huellaUna(h: HerramientaExterna): string {
  return createHash("sha256")
    .update(estable([h.description ?? "", h.inputSchema ?? null]), "utf8")
    .digest("hex");
}

export type Aceptadas = Array<{ n: string; h: string }>;

/** Lo que se guarda al firmar: nombre y huella de cada herramienta, ordenadas por nombre. */
export function aceptadasDe(herramientas: readonly HerramientaExterna[]): Aceptadas {
  return herramientas
    .map((h) => ({ n: h.name, h: huellaUna(h) }))
    .sort((a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : 0));
}

export interface Diferencias {
  /** Herramientas que antes no estaban. */
  anadidas: string[];
  /** Las que estaban y ya no. */
  quitadas: string[];
  /** Las que siguen, pero con otra descripción o esquema. */
  modificadas: string[];
}

/** Compara lo aceptado con lo que anuncia ahora el servidor. `aceptadas = null` (alta antigua): todo cuenta como añadido. */
export function comparar(
  aceptadas: Aceptadas | null,
  vivas: readonly HerramientaExterna[],
): Diferencias {
  const antes = new Map((aceptadas ?? []).map((x) => [x.n, x.h]));
  const ahora = new Map(aceptadasDe(vivas).map((x) => [x.n, x.h]));
  return {
    anadidas: [...ahora.keys()].filter((n) => !antes.has(n)).sort(),
    quitadas: [...antes.keys()].filter((n) => !ahora.has(n)).sort(),
    modificadas: [...ahora.keys()]
      .filter((n) => antes.has(n) && antes.get(n) !== ahora.get(n))
      .sort(),
  };
}
