"use client";

/**
 * Pantalla «Moderación» (el titular y los administradores con el permiso de moderar; doc 11).
 * Cada detección del sistema suspende la cuenta de forma TEMPORAL y espera aquí la revisión de una
 * persona: nada se bloquea de forma definitiva sin que alguien lo decida. Los casos más urgentes
 * (los que vencen antes) salen primero; los resueltos, al final.
 */
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { useState } from "react";
import { useModeracion } from "@/componentes/administracion/ProveedorModeracion";
import { useCuando } from "@/componentes/panel/useCuando";
import { Boton } from "@/componentes/ui/Boton";
import { Etiqueta, type EstadoEtiqueta } from "@/componentes/ui/Etiqueta";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import type { CasoModeracion, EstadoCaso, SeveridadCaso } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { CLAVE_CATEGORIA } from "./categoriasCaso";
import { ModalRevisarCaso } from "./ModalRevisarCaso";

const COLOR_SEVERIDAD: Record<SeveridadCaso, EstadoEtiqueta> = {
  critical: "failed",
  grave: "rejected",
  light: "pending_approval",
};
const TEXTO_SEVERIDAD: Record<SeveridadCaso, ClaveTexto> = {
  critical: "sevCritical",
  grave: "sevGrave",
  light: "sevLight",
};
const TEXTO_ESTADO: Record<EstadoCaso, ClaveTexto> = {
  open: "stOpen",
  statement: "stStatement",
  done: "stDone",
};

const HORA_MS = 3_600_000;

export function Moderacion() {
  const t = useTexto();
  const { casos, cargando, error, recargar, reemplazar } = useModeracion();
  const cuando = useCuando();
  const [revisando, setRevisando] = useState<CasoModeracion | null>(null);
  // «Ahora» se fija al abrir la pantalla (los plazos no cambian solos en cada pintado).
  const [ahora] = useState(() => Date.now());

  /** Plazo que queda: «24 h», «3 d» o «Vencido». */
  function plazo(vence: string): string {
    const horas = Math.ceil((Date.parse(vence) - ahora) / HORA_MS);
    if (horas <= 0) return t("modOverdue");
    if (horas <= 48) return t("modDueH", { n: horas });
    return t("modDueD", { n: Math.ceil(horas / 24) });
  }

  if (error) return <ErrorCarga mensaje="modLoadErr" error={error} onReintentar={recargar} />;
  if (cargando) {
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  }

  // Más urgentes primero; los resueltos, al final.
  const ordenados = [...casos].sort((a, b) => {
    if ((a.estado === "done") !== (b.estado === "done")) return a.estado === "done" ? 1 : -1;
    return Date.parse(a.vence) - Date.parse(b.vence);
  });

  return (
    <section>
      <p className="muted">{t("modIntro")}</p>
      <Tarjeta className="table-wrap" tabIndex={0} role="region" aria-label={t("title_moderation")}>
        <table>
          <thead>
            <tr>
              <th>{t("modAccount")}</th>
              <th>{t("modCategory")}</th>
              <th>{t("modSeverity")}</th>
              <th>{t("modDetected")}</th>
              <th>{t("modDue")}</th>
              <th>{t("colStatus")}</th>
              <th>
                <span className="sin-ver">{t("colActions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {ordenados.map((c) => (
              <tr key={c.id}>
                <td>
                  <b>{c.usuario}</b>
                </td>
                <td>{t(CLAVE_CATEGORIA[c.categoria])}</td>
                <td>
                  <Etiqueta estado={COLOR_SEVERIDAD[c.severidad]}>
                    {t(TEXTO_SEVERIDAD[c.severidad])}
                  </Etiqueta>
                </td>
                <td className="muted">{cuando(c.detectado)}</td>
                <td className="muted">{c.estado === "done" ? "—" : plazo(c.vence)}</td>
                <td>{t(TEXTO_ESTADO[c.estado])}</td>
                <td>
                  {c.estado !== "done" && (
                    <Boton
                      pequeno
                      aria-label={`${t("modReviewBtn")}: ${c.usuario}`}
                      onClick={() => setRevisando(c)}
                    >
                      {t("modReviewBtn")}
                    </Boton>
                  )}
                </td>
              </tr>
            ))}
            {ordenados.length === 0 && (
              <tr>
                <td colSpan={7} className="empty">
                  {t("modNone")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Tarjeta>

      <ModalRevisarCaso
        caso={revisando}
        onCerrar={() => setRevisando(null)}
        onResuelto={(resuelto) => {
          reemplazar(resuelto);
          setRevisando(null);
        }}
      />
    </section>
  );
}
