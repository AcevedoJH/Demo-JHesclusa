"use client";

/** Vista previa aproximada de la publicación, con el aspecto de Instagram (maqueta «.ig»). */
import { useState } from "react";
import type { Publicacion } from "@/datos/tipos";
import { IconoLapiz } from "@/componentes/ui/Iconos";
import { useTexto } from "@/i18n/proveedor";
import { gradienteDe } from "./muestras";

/** Nombre de la cuenta que se muestra en la vista previa. */
const CUENTA = "recuperafit";

/**
 * Muestra el texto EDITADO (el borrador), no el guardado, para que la persona vea
 * cómo quedará mientras escribe.
 */
export function VistaPreviaIG({
  publicacion,
  texto,
  onEditar,
}: {
  publicacion: Publicacion;
  texto: string;
  /** Si se da, aparece un lápiz que lleva a editar el texto (solo se ve cuando el formulario queda debajo). */
  onEditar?: () => void;
}) {
  const t = useTexto();
  // Si la imagen no carga (URL caída, bloqueada o de ejemplo), se queda el degradado con el nombre del tipo.
  const [fallida, setFallida] = useState<string | null>(null);
  const medio =
    publicacion.medio.tipo === "REELS"
      ? t("mediaReel")
      : publicacion.medio.tipo === "STORIES"
        ? t("mediaStory")
        : t("mediaImage");
  const conImagen = publicacion.medio.tipo === "IMAGE" && fallida !== publicacion.medio.url;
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
          {conImagen ? (
            // <img> normal a propósito: el panel referencia la URL y no la descarga ni la optimiza (doc 02).
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="ig-media-img"
              src={publicacion.medio.url}
              alt={publicacion.textoAlt ?? ""}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setFallida(publicacion.medio.url)}
            />
          ) : (
            medio
          )}
        </div>
        {/* El texto puede ser largo y tener scroll: se hace enfocable para poder leerlo con el teclado. */}
        <div className="ig-cap-caja">
          <div className="ig-cap" tabIndex={0} role="region" aria-label={t("previewText")}>
            <b>{CUENTA}</b> {texto || <span className="muted">{t("noTextShort")}</span>}
          </div>
          {onEditar && (
            <button
              type="button"
              className="ig-edit"
              onClick={onEditar}
              aria-label={t("editText")}
              title={t("editText")}
            >
              <IconoLapiz />
            </button>
          )}
        </div>
      </div>
      <p className="muted small">{t("previewNote")}</p>
    </div>
  );
}
