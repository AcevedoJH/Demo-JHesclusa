"use client";

/** Lista de publicaciones de la bandeja (columna izquierda). Cada elemento es un botón seleccionable. */
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import type { Publicacion } from "@/datos/tipos";
import { usePreferencias, useTexto } from "@/i18n/proveedor";
import { fechaCorta } from "@/lib/zonaHoraria";
import { urgencia, type OrdenConcreto } from "@/lib/ordenBandeja";
import { InsigniaModulo } from "./InsigniaModulo";
import { MiniaturaPublicacion } from "./MiniaturaPublicacion";
import { useCuando } from "./useCuando";

interface Props {
  publicaciones: Publicacion[];
  seleccionadaId: string | null;
  onSeleccionar: (id: string) => void;
  /** Texto cuando no hay ninguna (por defecto, «no hay publicaciones»). */
  textoVacio?: string;
  /** Orden aplicado: si es por fecha de entrada se muestra esa fecha; si no, la de publicación. */
  orden: OrdenConcreto;
  /** «Ahora» (ms) para marcar lo urgente. */
  ahora: number;
}

export function ListaPublicaciones({
  publicaciones,
  seleccionadaId,
  onSeleccionar,
  textoVacio,
  orden,
  ahora,
}: Props) {
  const t = useTexto();
  const { idioma } = usePreferencias();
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
            <MiniaturaPublicacion publicacion={p} />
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
                  {p.modulo === "webhook" || p.modulo === "email" ? (
                    <InsigniaModulo modulo={p.modulo} />
                  ) : (
                    p.medio.tipo
                  )}{" "}
                  ·{" "}
                  {orden.startsWith("created")
                    ? cuando(p.creadaEn)
                    : fechaCorta(p.publicarEn, idioma)}
                </span>
                {urgencia(p, ahora) && (
                  <span className={`due ${urgencia(p, ahora) === "vencida" ? "over" : ""}`.trim()}>
                    {urgencia(p, ahora) === "vencida" ? t("dueOver") : t("dueSoon")}
                  </span>
                )}
              </div>
            </div>
          </button>
        );
      })}
    </>
  );
}
