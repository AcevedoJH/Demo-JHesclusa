"use client";

/**
 * THEME and LANGUAGE selectors. Two presentations, as in the mockup:
 *  - "compact": the two selectors in a row (corner of the sign-in screens).
 *  - "full": each selector with its label (the application's sidebar).
 *  - "theme" / "language": a single selector (public site header on mobile: the language stays in view
 *    and the theme goes inside the dropdown menu).
 */
import { usePreferencias } from "@/i18n/proveedor";
import { SelectorSegmentado } from "@/componentes/ui/SelectorSegmentado";
import { IconoLuna, IconoSistema, IconoSol } from "@/componentes/ui/Iconos";
import type { Idioma, Tema } from "@/lib/preferencias";

interface Props {
  variante?: "compacto" | "completo" | "tema" | "idioma";
  /** Extra classes, e.g. "prefs-floating" to place it in the corner. */
  className?: string;
}

export function Preferencias({ variante = "compacto", className = "" }: Props) {
  const { t, tema, setTema, idioma, setIdioma } = usePreferencias();

  const selectorTema = (
    <SelectorSegmentado<Tema>
      etiquetaGrupo={t("prefTheme")}
      valor={tema}
      onCambio={setTema}
      opciones={[
        { valor: "light", contenido: <IconoSol />, etiqueta: t("themeLight") },
        { valor: "dark", contenido: <IconoLuna />, etiqueta: t("themeDark") },
        { valor: "system", contenido: <IconoSistema />, etiqueta: t("themeSystem") },
      ]}
    />
  );

  const selectorIdioma = (
    <SelectorSegmentado<Idioma>
      etiquetaGrupo={t("prefLang")}
      valor={idioma}
      onCambio={setIdioma}
      opciones={[
        { valor: "es", contenido: "ES", etiqueta: "Español", lang: "es" },
        { valor: "en", contenido: "EN", etiqueta: "English", lang: "en" },
      ]}
    />
  );

  if (variante === "tema") return <div className={`prefs ${className}`}>{selectorTema}</div>;
  if (variante === "idioma") return <div className={`prefs ${className}`}>{selectorIdioma}</div>;

  if (variante === "completo") {
    return (
      <div className={`prefs ${className}`}>
        <div className="pref-row">
          <span>{t("prefTheme")}</span>
          {selectorTema}
        </div>
        <div className="pref-row">
          <span>{t("prefLang")}</span>
          {selectorIdioma}
        </div>
      </div>
    );
  }

  return (
    <div className={`prefs ${className}`}>
      {selectorTema}
      {selectorIdioma}
    </div>
  );
}
