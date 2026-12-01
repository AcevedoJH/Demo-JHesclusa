/**
 * Categorías de servidor (ADR-029). Lista cerrada compartida por el panel y la API: la propone el catálogo
 * o la elige la persona, y decide en qué sección de la barra lateral aparece el servidor.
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
