"use client";

/**
 * Publication thumbnail (list and mobile selector): the real photo if it is an image with a URL, the FIRST
 * FRAME if it is a video (Reel/Story), and the fallback gradient if there is no media or it does not load.
 * Decorative: the title is already beside it (empty alt).
 */
import { useState } from "react";
import type { Publicacion } from "@/datos/tipos";
import { esMedioVideo, gradienteDe } from "./muestras";

export function MiniaturaPublicacion({
  publicacion,
  className = "thumb",
}: {
  publicacion: Publicacion;
  className?: string;
}) {
  const [fallida, setFallida] = useState<string | null>(null);
  const { tipo, url } = publicacion.medio;
  const conImagen = tipo === "IMAGE" && !!url && fallida !== url;
  const conVideo = esMedioVideo(publicacion.medio) && !!url && fallida !== url;
  return (
    <span
      className={className}
      style={{ background: gradienteDe(publicacion.muestraColor) }}
      aria-hidden="true"
    >
      {conImagen && (
        // Plain <img> on purpose: the panel references the URL and neither downloads nor optimises it.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="thumb-img"
          src={url}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFallida(url)}
        />
      )}
      {conVideo && (
        // <video> without controls, muted and not playing: `preload="metadata"` asks only for the header and the browser
        // paints the first frame (`#t=0.001` forces one to be painted on Safari/iOS). The video is not downloaded.
        <video
          className="thumb-img"
          src={`${url}#t=0.001`}
          muted
          playsInline
          preload="metadata"
          tabIndex={-1}
          onError={() => setFallida(url)}
        />
      )}
    </span>
  );
}
