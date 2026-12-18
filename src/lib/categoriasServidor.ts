/**
 * Server categories. Closed list shared by the panel and the API: the catalogue proposes it
 * or the person chooses it, and it decides in which sidebar section the server appears.
 */
export const CATEGORIAS_SERVIDOR = [
  "social",
  "correo",
  "calendario",
  "notas",
  "mensajeria",
  "otros",
] as const;

export type CategoriaServidor = (typeof CATEGORIAS_SERVIDOR)[number];
