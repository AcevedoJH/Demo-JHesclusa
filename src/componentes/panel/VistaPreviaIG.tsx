"use client";

/** Vista previa aproximada de la publicación, con el aspecto de Instagram (maqueta «.ig»). */
import type { Publicacion } from "@/datos/tipos";
import { useTexto } from "@/i18n/proveedor";
import { gradienteDe } from "./muestras";

/** Nombre de la cuenta que se muestra en la vista previa. */
const CUENTA = "recuperafit";

/**
 * Muestra el texto EDITADO (el borrador), no el guardado, para que la persona vea
 * cómo quedará mientras escribe.
 */
export function VistaPreviaIG({ publicacion, texto }: { publicacion: Publicacion; texto: string }) {
  const t = useTexto();
  const medio =
    publicacion.medio.tipo === "REELS"
      ? t("mediaReel")
      : publicacion.medio.tipo === "STORIES"
        ? t("mediaStory")
        : t("mediaImage");
  return (
    <div>
      <div className="ig" role="group" aria-label={t("preview")}>
        <div className="ig-head">
          <div className="avatar" aria-hidden="true">
            R
          </div>
          {CUENTA}
        </div>
        <div className="ig-media" style={{ background: gradienteDe(publicacion.muestraColor) }}>
          {medio}
        </div>
        {/* El texto puede ser largo y tener scroll: se hace enfocable para poder leerlo con el teclado. */}
        <div className="ig-cap" tabIndex={0} role="region" aria-label={t("previewText")}>
          <b>{CUENTA}</b> {texto || <span className="muted">{t("noTextShort")}</span>}
        </div>
      </div>
      <p className="muted small">{t("previewNote")}</p>
    </div>
  );
}
