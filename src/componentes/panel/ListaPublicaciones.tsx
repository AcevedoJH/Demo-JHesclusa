"use client";

/** Inbox publication list (left column). Each element is a selectable button. */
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
  /** Text when there is none (by default, "no publications"). */
  textoVacio?: string;
  /** Order applied: if by entry date that date is shown; otherwise, the publication date. */
  orden: OrdenConcreto;
  /** "Now" (ms) to mark what is urgent. */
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
        // The title is the first line of the text (or "no text" for STORIES).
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
                {/* In the trash that is shown, not the state it had. */}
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
