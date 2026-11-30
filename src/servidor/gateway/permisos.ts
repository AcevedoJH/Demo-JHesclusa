/**
 * Permisos por herramienta del gateway (BE-7, paso 7.5). La política es de CADA SERVIDOR (la define su dueño):
 *   - `null`  → todas las herramientas del servidor están permitidas;
 *   - lista   → SOLO esas (una herramienta nueva que aparezca en el servidor queda bloqueada hasta añadirla);
 *   - `[]`    → ninguna.
 * Lo no permitido ni se ve en `tools/list` ni se puede llamar con `tools/call` (y la llamada ni llega al servidor).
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
