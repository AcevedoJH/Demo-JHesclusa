/**
 * Las 9 categorías de motivo de una medida sobre una cuenta (doc 11 §12.1). Debe coincidir SIEMPRE con
 * `CATEGORIAS` del servidor (`src/servidor/moderacion/transiciones.ts`) y con la maqueta; una prueba lo comprueba.
 * La gravedad decide qué se recomienda y si se puede bloquear directamente (solo las críticas).
 */
export type GravedadCategoria = "critical" | "grave" | "light";

export const CATEGORIAS_MODERACION = [
  { id: "security", hecho: "mtFact_security", clave: "mcSecurity", gravedad: "critical" },
  { id: "illegal", hecho: "mtFact_illegal", clave: "mcIllegal", gravedad: "critical" },
  { id: "fraud", hecho: "mtFact_fraud", clave: "mcFraud", gravedad: "critical" },
  { id: "evasion", hecho: "mtFact_evasion", clave: "mcEvasion", gravedad: "critical" },
  { id: "third_data", hecho: "mtFact_thirdData", clave: "mcThirdData", gravedad: "grave" },
  { id: "minor", hecho: "mtFact_minor", clave: "mcMinor", gravedad: "grave" },
  { id: "other", hecho: "mtFact_other", clave: "mcOther", gravedad: "grave" },
  { id: "spam", hecho: "mtFact_spam", clave: "mcSpam", gravedad: "light" },
  { id: "misuse", hecho: "mtFact_misuse", clave: "mcMisuse", gravedad: "light" },
] as const;

export type CategoriaModeracion = (typeof CATEGORIAS_MODERACION)[number]["id"];
export type ClaveHecho = (typeof CATEGORIAS_MODERACION)[number]["hecho"];
export type ClaveCategoria = (typeof CATEGORIAS_MODERACION)[number]["clave"];

/** La clave de texto de una categoría, o la de «Otro incumplimiento» si el servidor manda una que no conocemos. */
export function claveDeCategoria(id: string | null | undefined): ClaveCategoria {
  return CATEGORIAS_MODERACION.find((c) => c.id === id)?.clave ?? "mcOther";
}
