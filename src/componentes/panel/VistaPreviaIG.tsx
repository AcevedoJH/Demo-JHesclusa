"use client";

/** Approximate preview of the publication, with Instagram's look. */
import { useState } from "react";
import type { Publicacion } from "@/datos/tipos";
import { IconoLapiz } from "@/componentes/ui/Iconos";
import { useTexto } from "@/i18n/proveedor";
import { esMedioVideo, gradienteDe } from "./muestras";

/** Account name shown in the preview. */
const CUENTA = "recuperafit";

/**
 * It shows the EDITED text (the draft), not the stored one, so the person sees
 * how it will look while typing.
 */
export function VistaPreviaIG({
  publicacion,
  texto,
  onEditar,
}: {
  publicacion: Publicacion;
  texto: string;
  /** If given, a pencil appears that leads to editing the text (only seen when the form is below). */
  onEditar?: () => void;
}) {
  const t = useTexto();
  // If the image does not load (dead, blocked or sample URL), the gradient with the type's name stays.
  const [fallida, setFallida] = useState<string | null>(null);
  const medio =
    publicacion.medio.tipo === "REELS"
      ? t("mediaReel")
      : publicacion.medio.tipo === "STORIES"
        ? t("mediaStory")
        : t("mediaImage");
  const conImagen = publicacion.medio.tipo === "IMAGE" && fallida !== publicacion.medio.url;
  const esVideo = esMedioVideo(publicacion.medio);
  const conVideo = esVideo && fallida !== publicacion.medio.url;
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
            // Plain <img> on purpose: the panel references the URL and neither downloads nor optimises it.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="ig-media-img"
              src={publicacion.medio.url}
              alt={publicacion.textoAlt ?? ""}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setFallida(publicacion.medio.url)}
            />
          ) : conVideo ? (
            // A plain <video> on purpose (like <img>): the browser requests the file from its URL; the panel does not
            // download it. `preload="metadata"` fetches only the header (first frame), not the whole video; nothing
            // else is transferred until it is played. WITH sound (no `muted` or `autoPlay`): whoever approves must be able to
            // hear exactly what will be published (music included), and nothing plays until they decide.
            <video
              className="ig-media-img"
              src={publicacion.medio.url}
              controls
              playsInline
              preload="metadata"
              aria-label={publicacion.textoAlt ?? medio}
              onError={() => setFallida(publicacion.medio.url)}
            />
          ) : (
            <>
              {medio}
              {esVideo && <span className="ig-media-nota">{t("mediaVideoFail")}</span>}
            </>
          )}
        </div>
        {/* The text may be long and scroll: it is made focusable so it can be read with the keyboard. */}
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
