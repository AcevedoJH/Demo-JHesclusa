/**
 * Plantilla automática del texto que verá la persona (doc 11 §12.2): saludo + hecho de la categoría + consecuencia de
 * la medida. Se rellena sola al elegir la categoría o el resultado; el titular puede editarla. Es una función pura:
 * recibe `t` (el traductor) para que sirva en español e inglés. Mismo contenido que la maqueta (`tplText`).
 * El sistema añade SIEMPRE, fuera de este texto, la categoría, que decide una persona y cómo reclamar.
 */
import type { ClaveTexto } from "@/i18n/es";
import { CATEGORIAS_MODERACION } from "./categoriasModeracion";

type Traductor = (clave: ClaveTexto, params?: Record<string, string | number>) => string;

export function plantillaMedida(
  t: Traductor,
  tipo: "suspend" | "block" | "reactivate",
  categoria: string,
  /** Con `reactivate`: el aviso que se registra (1, 2…); 0 = reactivar sin aviso. */
  avisoNuevo = 0,
): string {
  if (tipo === "reactivate") {
    if (!avisoNuevo) return t("mtReactClear");
    return (
      t("mtReactWarn", { n: avisoNuevo }) + (avisoNuevo === 2 ? ` ${t("mtReactWarnLast")}` : "")
    );
  }
  const cat = CATEGORIAS_MODERACION.find((c) => c.id === categoria);
  if (!cat) return "";
  return `${t("mtHi")} ${t(cat.hecho)} ${t(tipo === "block" ? "mtBlock" : "mtSusp")}`;
}
