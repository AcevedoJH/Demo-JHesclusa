"use client";

/**
 * Pantalla «Denuncias» (BE-17; doc 11 §8, DSA art. 16): los avisos de contenido ilícito que envía cualquier persona
 * desde el formulario público. Las abiertas salen primero, con los avisos de abuso sexual infantil arriba y las más
 * antiguas antes (el plazo corre desde la recepción). Cada una pasa de «Recibida» a «En revisión» y se cierra como
 * «Resuelta» o «Rechazada» con una DECISIÓN MOTIVADA, que se comunica a quien avisó si dejó correo (art. 16.5).
 */
import { useEffect, useState } from "react";
import { useCuando } from "@/componentes/panel/useCuando";
import { Alerta } from "@/componentes/ui/Alerta";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { Etiqueta, type EstadoEtiqueta } from "@/componentes/ui/Etiqueta";
import { Modal } from "@/componentes/ui/Modal";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { ErrorFuente } from "@/datos/errores";
import { useUsuarioActual } from "@/datos/sesion";
import { cumple } from "@/lib/permisos";
import { useDatos } from "@/datos/fuente";
import type { DenunciaRecibida, EstadoDenuncia } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";

const TEXTO_ESTADO: Record<EstadoDenuncia, ClaveTexto> = {
  received: "rptReceived",
  under_review: "rptUnderReview",
  resolved: "rptResolved",
  rejected: "rptRejected",
};
const COLOR_ESTADO: Record<EstadoDenuncia, EstadoEtiqueta> = {
  received: "pending_approval",
  under_review: "processing",
  resolved: "published",
  rejected: "rejected",
};
const MAX_DECISION = 1000;
const cerrada = (d: DenunciaRecibida) => d.estado === "resolved" || d.estado === "rejected";

export function Denuncias() {
  const t = useTexto();
  const datos = useDatos();
  const cuando = useCuando();
  const [lista, setLista] = useState<DenunciaRecibida[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [abierta, setAbierta] = useState<DenunciaRecibida | null>(null);

  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let activo = true;
    datos.bandejaDenuncias.listar().then(
      (l) => activo && setLista(l),
      (e) => activo && setError(e),
    );
    return () => {
      activo = false;
    };
  }, [datos, intento]);

  const reintentar = () => {
    setError(null);
    setIntento((n) => n + 1);
  };

  if (error) return <ErrorCarga mensaje="rptLoadErr" error={error} onReintentar={reintentar} />;
  if (!lista)
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );

  return (
    <section>
      <p className="muted">{t("rptIntro")}</p>
      <Tarjeta className="table-wrap" tabIndex={0} role="region" aria-label={t("title_reports")}>
        <table>
          <thead>
            <tr>
              <th>{t("rptRef")}</th>
              <th>{t("rptLocation")}</th>
              <th>{t("rptReceivedAt")}</th>
              <th>{t("colStatus")}</th>
              <th>
                <span className="sin-ver">{t("colActions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lista.map((d) => (
              <tr key={d.id}>
                <td>
                  <b className="mono">{d.referencia}</b>
                  {d.abusoInfantil && (
                    <>
                      {" "}
                      <Etiqueta estado="failed">{t("rptChildAbuse")}</Etiqueta>
                    </>
                  )}
                </td>
                <td className="muted" style={{ overflowWrap: "anywhere" }}>
                  {d.ubicacion}
                </td>
                <td className="muted">{cuando(d.recibidaEn)}</td>
                <td>
                  <Etiqueta estado={COLOR_ESTADO[d.estado]}>{t(TEXTO_ESTADO[d.estado])}</Etiqueta>
                </td>
                <td>
                  <Boton
                    pequeno
                    aria-label={`${t(cerrada(d) ? "rptView" : "rptReview")}: ${d.referencia}`}
                    onClick={() => setAbierta(d)}
                  >
                    {t(cerrada(d) ? "rptView" : "rptReview")}
                  </Boton>
                </td>
              </tr>
            ))}
            {lista.length === 0 && (
              <tr>
                <td colSpan={5} className="empty">
                  {t("rptNone")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Tarjeta>

      <Modal abierto={abierta !== null} titulo={t("rptReview")} onCerrar={() => setAbierta(null)}>
        {abierta && (
          <Detalle
            key={abierta.id}
            denuncia={abierta}
            onCerrar={() => setAbierta(null)}
            onCambio={(d) => {
              setLista((l) => (l ? l.map((x) => (x.id === d.id ? d : x)) : l));
              setAbierta(d);
            }}
          />
        )}
      </Modal>
    </section>
  );
}

function Detalle({
  denuncia,
  onCerrar,
  onCambio,
}: {
  denuncia: DenunciaRecibida;
  onCerrar: () => void;
  onCambio: (d: DenunciaRecibida) => void;
}) {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const [decision, setDecision] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  const d = denuncia;
  // «Solo ver»: puede leerla, pero decidir y responder pide «ver y gestionar» (el servidor lo exige igualmente).
  const yo = useUsuarioActual();
  const puedeDecidir = !!yo && cumple(yo, "moderation_manage");

  async function aplicar(estado: "under_review" | "resolved" | "rejected") {
    if (enviando) return;
    if (estado !== "under_review" && decision.trim().length < 10)
      return setError("rptNeedDecision");
    setError(null);
    setEnviando(true);
    try {
      const r = await datos.bandejaDenuncias.decidir(d.id, estado, decision.trim() || undefined);
      onCambio(r.denuncia);
      if (estado === "under_review") avisar(t("rptToastReview"));
      else avisar(t(r.avisado ? "rptToastClosedMail" : "rptToastClosed"));
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "estado") setError("errState");
      else setError(claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <p className="small">
        <b className="mono">{d.referencia}</b> · {t(TEXTO_ESTADO[d.estado])}
        {d.abusoInfantil && (
          <>
            {" "}
            <Etiqueta estado="failed">{t("rptChildAbuse")}</Etiqueta>
          </>
        )}
      </p>
      <p className="small">
        <b>{t("rptContent")}</b>
        <br />
        <span style={{ whiteSpace: "pre-wrap" }}>{d.contenido}</span>
      </p>
      <p className="small" style={{ overflowWrap: "anywhere" }}>
        <b>{t("rptLocation")}</b>
        <br />
        {d.ubicacion}
      </p>
      <p className="small">
        <b>{t("rptReason")}</b>
        <br />
        <span style={{ whiteSpace: "pre-wrap" }}>{d.motivo}</span>
      </p>
      <p className="small">
        <b>{t("rptReporter")}</b>
        <br />
        {d.nombre || d.correo ? (
          <>
            {d.nombre} {d.correo && <>· {d.correo}</>}
          </>
        ) : d.contestable ? (
          <span className="muted">{t("rptContactHidden")}</span>
        ) : (
          <span className="muted">{t("rptAnonymous")}</span>
        )}
      </p>

      {cerrada(d) || !puedeDecidir ? (
        <>
          <p className="small">
            <b>{t("rptDecision")}</b>
            <br />
            {d.decision ? (
              <span style={{ whiteSpace: "pre-wrap" }}>{d.decision}</span>
            ) : (
              <span className="muted">{t("rptViewOnly")}</span>
            )}
          </p>
          <div className="actions" style={{ border: 0 }}>
            <Boton onClick={onCerrar}>{t("close")}</Boton>
          </div>
        </>
      ) : (
        <>
          <div style={{ marginTop: 10 }}>
            <AreaTexto
              etiqueta={t("rptDecisionLbl")}
              maxLength={MAX_DECISION}
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
              style={{ minHeight: 80 }}
            />
            <p className="hint">{t(d.contestable ? "rptWillNotify" : "rptNoMail")}</p>
          </div>
          {error && (
            <Alerta tipo="err" style={{ marginTop: 10 }}>
              {t(error)}
            </Alerta>
          )}
          <div className="actions" style={{ border: 0, marginTop: 12, flexWrap: "wrap" }}>
            <Boton onClick={onCerrar}>{t("cancel")}</Boton>
            {d.estado === "received" && (
              <Boton alFinal disabled={enviando} onClick={() => aplicar("under_review")}>
                {t("rptToReview")}
              </Boton>
            )}
            <Boton
              alFinal={d.estado !== "received"}
              variante="primary"
              disabled={enviando}
              onClick={() => aplicar("resolved")}
            >
              {t("rptResolve")}
            </Boton>
            <Boton variante="danger" disabled={enviando} onClick={() => aplicar("rejected")}>
              {t("rptReject")}
            </Boton>
          </div>
        </>
      )}
    </>
  );
}
