"use client";

/**
 * Detail of a proposal from a module that is NOT Instagram (webhook or email) in a multipurpose
 * server's inbox. It is READ-ONLY: there is nothing to edit. If something does not convince, it is rejected with a
 * reason and the agent proposes another. It can be approved (it is sent immediately) or rejected.
 *
 * Privacy: for emails the server deletes the content on rejecting, on expiry and after 30 days; then
 * only the note "content deleted" remains here. The webhook's address and keys are never shown.
 */
import { useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { Boton } from "@/componentes/ui/Boton";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { Modal } from "@/componentes/ui/Modal";
import { useAviso } from "@/componentes/ui/Avisos";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { Publicacion } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import { usePreferencias } from "@/i18n/proveedor";
import { MAX_MOTIVO } from "@/lib/reglasPublicacion";
import { formatearFechaHora } from "@/lib/zonaHoraria";
import type { AlertaBandeja } from "./DetallePublicacion";
import { InsigniaModulo } from "./InsigniaModulo";
import { useBandeja } from "./ProveedorBandeja";

interface Props {
  publicacion: Publicacion;
  onAlerta: (alerta: AlertaBandeja | null) => void;
  onReiniciar: () => void;
}

export function DetalleModulo({ publicacion: p, onAlerta, onReiniciar }: Props) {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const { reemplazar, recargar } = useBandeja();
  const [ocupado, setOcupado] = useState(false);
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  // The version seen on opening: if someone else changed something, the server answers with a conflict.
  const [versionBase] = useState(p.version);
  const d = p.datosModulo ?? {};
  const pendiente = p.estado === "pending_approval";

  async function ejecutar(accion: () => Promise<void>) {
    onAlerta(null);
    setOcupado(true);
    try {
      await accion();
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "version") {
        recargar();
        onAlerta({ tipo: "warn", clave: "conflictChanged" });
      } else if (err instanceof ErrorFuente && err.codigo === "estado") {
        recargar();
        onAlerta({ tipo: "err", clave: "errState" });
      } else onAlerta({ tipo: "err", clave: claveDeError(err) });
    } finally {
      setOcupado(false);
    }
  }

  const aprobar = () =>
    ejecutar(async () => {
      const aprobada = await datos.bandeja.aprobar(p.id, versionBase, { ahora: false });
      reemplazar(aprobada);
      onReiniciar();
      avisar(t("mqApprovedToast"));
    });

  const rechazar = () =>
    ejecutar(async () => {
      if (!motivo.trim()) return avisar(t("reasonReq"));
      const rechazada = await datos.bandeja.rechazar(p.id, versionBase, motivo);
      setRechazando(false);
      reemplazar(rechazada);
      onReiniciar();
      avisar(t("rejectedToast"));
    });

  const http = d.resultado?.http_status;
  const motivoMostrado = p.rechazoMotivo ?? p.motivoServidor?.texto ?? p.error;

  return (
    <div className="detail">
      <div className="form" style={{ gridColumn: "1 / -1" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <InsigniaModulo modulo={p.modulo ?? "email"} />
          <Etiqueta estado={p.estado}>{t(`st_${p.estado}` as const)}</Etiqueta>
          <span className="muted small">{formatearFechaHora(p.creadaEn, idioma)}</span>
        </div>

        <Alerta tipo="info">{t("mqReadOnly")}</Alerta>

        {p.modulo === "webhook" && (
          <>
            <p className="small" style={{ margin: 0 }}>
              <b>{t("mqEvent")}:</b> <span className="mono">{d.evento ?? "—"}</span>
            </p>
            {d.carga !== undefined && (
              <>
                <div style={{ fontWeight: 600 }}>{t("mqPayload")}</div>
                <pre className="mono small" style={{ whiteSpace: "pre-wrap", margin: 0 }}>
                  {d.carga}
                </pre>
              </>
            )}
          </>
        )}

        {p.modulo === "email" && (
          <>
            {d.contenidoBorrado ? (
              <Alerta tipo="warn">{t("mqErased")}</Alerta>
            ) : (
              <>
                <p className="small" style={{ margin: 0 }}>
                  <b>{t("mqTo")}:</b> <span className="mono">{(d.para ?? []).join(", ")}</span>
                </p>
                <p className="small" style={{ margin: 0 }}>
                  <b>{t("mqSubject")}:</b> {d.asunto}
                </p>
                <pre className="small" style={{ whiteSpace: "pre-wrap", margin: 0 }}>
                  {d.cuerpo}
                </pre>
              </>
            )}
            {d.numDestinatarios !== undefined && (
              <p className="small muted" style={{ margin: 0 }}>
                {t("mqRecipients", { n: d.numDestinatarios })}
              </p>
            )}
          </>
        )}

        {http !== undefined && (
          <p className="small" style={{ margin: 0 }}>
            <b>{t("mqResult")}:</b> HTTP {String(http)}
          </p>
        )}
        {motivoMostrado && (
          <Alerta tipo={p.estado === "failed" ? "err" : "warn"}>
            {t("mqReason")}: {motivoMostrado}
          </Alerta>
        )}

        {pendiente && (
          <div className="actions">
            <Boton variante="danger" onClick={() => setRechazando(true)} disabled={ocupado}>
              {t("reject")}
            </Boton>
            <Boton variante="primary" alFinal onClick={aprobar} disabled={ocupado}>
              {t("mqApprove")}
            </Boton>
          </div>
        )}
      </div>

      <Modal abierto={rechazando} titulo={t("rjTitle")} onCerrar={() => setRechazando(false)}>
        <p className="muted small">{t("rjText")}</p>
        <AreaTexto
          etiqueta={t("rjLabel")}
          maxLength={MAX_MOTIVO}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          style={{ minHeight: 90 }}
        />
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton onClick={() => setRechazando(false)}>{t("cancel")}</Boton>
          <Boton variante="danger" alFinal onClick={rechazar} disabled={ocupado}>
            {t("reject")}
          </Boton>
        </div>
      </Modal>
    </div>
  );
}
