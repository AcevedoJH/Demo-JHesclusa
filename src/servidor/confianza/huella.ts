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
