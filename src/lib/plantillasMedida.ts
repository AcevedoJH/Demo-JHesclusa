/**
 * Automatic template of the text the person will see: greeting + the category's fact + the consequence of
 * the measure. It fills itself in when the category or the outcome is chosen; the owner can edit it. It is a pure function:
 * it receives `t` (the translator) so it works in Spanish and English. Same content as the mockup (`tplText`).
 * The system ALWAYS adds, outside this text, the category, which a person decides, and how to appeal.
 */
import type { ClaveTexto } from "@/i18n/es";
import { CATEGORIAS_MODERACION } from "./categoriasModeracion";

type Traductor = (clave: ClaveTexto, params?: Record<string, string | number>) => string;

export function plantillaMedida(
  t: Traductor,
  tipo: "suspend" | "block" | "reactivate",
  categoria: string,
  /** With `reactivate`: the warning being recorded (1, 2…); 0 = reactivate without a warning. */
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
