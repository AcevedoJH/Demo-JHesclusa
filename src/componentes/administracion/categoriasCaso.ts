/** Text of each category of a moderation case. */
import type { CategoriaCaso } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";

export const CLAVE_CATEGORIA: Record<CategoriaCaso, ClaveTexto> = {
  thirdPartyData: "catThirdPartyData",
  phishing: "catPhishing",
  spam: "catSpam",
};
