"use client";

/** Lista de publicaciones de la bandeja (columna izquierda). Cada elemento es un botón seleccionable. */
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import type { Publicacion } from "@/datos/tipos";
import { useTexto } from "@/i18n/proveedor";
import { gradienteDe } from "./muestras";
import { useCuando } from "./useCuando";

interface Props {
  publicaciones: Publicacion[];
  seleccionadaId: string | null;
  onSeleccionar: (id: string) => void;
  /** Texto cuando no hay ninguna (por defecto, «no hay publicaciones»). */
  textoVacio?: string;
}

export function ListaPublicaciones({
  publicaciones,
  seleccionadaId,
  onSeleccionar,
  textoVacio,
}: Props) {
  const t = useTexto();
  const cuando = useCuando();

  if (publicaciones.length === 0)
    return <div className="empty">{textoVacio ?? t("emptyList")}</div>;

  return (
    <>
      {publicaciones.map((p) => {
        const activa = p.id === seleccionadaId;
        // El título es la primera línea del texto (o «sin texto» para las STORIES).
        const titulo = p.texto?.split("\n")[0] || t("noText", { type: p.medio.tipo });
        return (
          <button
            key={p.id}
            type="button"
            className={`item ${activa ? "active" : ""}`.trim()}
            aria-current={activa}
            onClick={() => onSeleccionar(p.id)}
          >
            <div
              className="thumb"
              style={{ background: gradienteDe(p.muestraColor) }}
              aria-hidden="true"
            />
            <div>
              <div className="t">{titulo}</div>
              <div className="meta">
                {/* En la papelera se muestra eso, no el estado que tenía. */}
                {p.enPapelera ? (
                  <Etiqueta estado="offline">{t("st_trash")}</Etiqueta>
                ) : (
                  <Etiqueta estado={p.estado}>{t(`st_${p.estado}` as const)}</Etiqueta>
                )}
                <span className="muted small">
                  {p.medio.tipo} · {cuando(p.creadaEn)}
                </span>
              </div>
            </div>
          </button>
        );
      })}
    </>
  );
}
