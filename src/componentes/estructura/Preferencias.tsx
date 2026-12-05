"use client";

/**
 * Selectores de TEMA e IDIOMA. Dos presentaciones, como en la maqueta:
 *  - «compacto»: los dos selectores en una fila (esquina de las pantallas de acceso).
 *  - «completo»: cada selector con su rótulo (barra lateral de la aplicación).
 *  - «tema» / «idioma»: un solo selector (cabecera del sitio público en móvil: el idioma queda a la vista
 *    y el tema va dentro del menú desplegado).
 */
import { usePreferencias } from "@/i18n/proveedor";
import { SelectorSegmentado } from "@/componentes/ui/SelectorSegmentado";
import { IconoLuna, IconoSistema, IconoSol } from "@/componentes/ui/Iconos";
import type { Idioma, Tema } from "@/lib/preferencias";

interface Props {
  variante?: "compacto" | "completo" | "tema" | "idioma";
  /** Clases extra, p. ej. «prefs-floating» para colocarlo en la esquina. */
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
