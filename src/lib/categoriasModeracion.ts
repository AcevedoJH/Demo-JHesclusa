/**
 * The 9 reason categories of a measure on an account. It must ALWAYS match
 * `CATEGORIAS` on the server (`src/servidor/moderacion/transiciones.ts`) and the mockup; a test checks it.
 * Severity decides what is recommended and whether it can be blocked directly (only the critical ones).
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

/** The text key of a category, or that of "Other breach" if the server sends one we do not know. */
export function claveDeCategoria(id: string | null | undefined): ClaveCategoria {
  return CATEGORIAS_MODERACION.find((c) => c.id === id)?.clave ?? "mcOther";
}
