/**
 * Per-tool permissions of the gateway. The policy belongs to EACH SERVER (its owner defines it):
 *   - `null`  → all the server's tools are allowed;
 *   - a list  → ONLY those (a new tool appearing on the server stays blocked until added);
 *   - `[]`    → none.
 * What is not allowed is neither visible in `tools/list` nor callable with `tools/call` (and the call does not even reach the server).
 */
export type Politica = string[] | null;

export function herramientaPermitida(politica: Politica, nombre: string): boolean {
  return politica === null || politica.includes(nombre);
}

export function filtrarHerramientas<T extends { name: string }>(
  politica: Politica,
  lista: T[],
): T[] {
  return politica === null ? lista : lista.filter((h) => politica.includes(h.name));
}
