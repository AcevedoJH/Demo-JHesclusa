/** Texto de cada categoría de un caso de moderación (doc 11 §5.2). */
import type { CategoriaCaso } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";

export const CLAVE_CATEGORIA: Record<CategoriaCaso, ClaveTexto> = {
  thirdPartyData: "catThirdPartyData",
  phishing: "catPhishing",
  spam: "catSpam",
};
