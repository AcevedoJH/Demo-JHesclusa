/**
 * Fingerprint of an external server's tool list (also used by the re-confirmation). It covers name, description and input schema of EACH tool: if the
 * server changes any of them, the fingerprint changes. It does not depend on the order in which they are announced.
 */
import { createHash } from "node:crypto";

export interface HerramientaExterna {
  name: string;
  description?: string;
  inputSchema?: unknown;
}

/** JSON with the objects' keys sorted (stable form). */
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

/** Fingerprint of ONE tool (its description and schema; the name is the key). */
function huellaUna(h: HerramientaExterna): string {
  return createHash("sha256")
    .update(estable([h.description ?? "", h.inputSchema ?? null]), "utf8")
    .digest("hex");
}

export type Aceptadas = Array<{ n: string; h: string }>;

/** What is stored when signing: name and fingerprint of each tool, sorted by name. */
export function aceptadasDe(herramientas: readonly HerramientaExterna[]): Aceptadas {
  return herramientas
    .map((h) => ({ n: h.name, h: huellaUna(h) }))
    .sort((a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : 0));
}

export interface Diferencias {
  /** Tools that were not there before. */
  anadidas: string[];
  /** Those that were there and no longer are. */
  quitadas: string[];
  /** Those that remain, but with another description or schema. */
  modificadas: string[];
}

/** Compares what was accepted with what the server announces now. `aceptadas = null` (old registration): everything counts as added. */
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
