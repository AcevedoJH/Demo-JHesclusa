"use client";

/**
 * Miniatura de una publicación (lista y selector móvil): la foto real si es una imagen con URL, y el
 * degradado de respaldo si no hay foto o no carga. Decorativa: el título ya está al lado (alt vacío).
 */
import { useState } from "react";
import type { Publicacion } from "@/datos/tipos";
import { gradienteDe } from "./muestras";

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
  return (
    <span
      className={className}
      style={{ background: gradienteDe(publicacion.muestraColor) }}
      aria-hidden="true"
    >
      {conImagen && (
        // <img> normal a propósito: el panel referencia la URL y no la descarga ni la optimiza (doc 02).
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
    </span>
  );
}
