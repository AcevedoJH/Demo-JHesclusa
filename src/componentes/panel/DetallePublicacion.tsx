"use client";

/**
 * Detail of a publication: preview, edit form (text, alternative text and
 * date), edit history and actions (save, reject, approve).
 *
 * Important rules:
 *  - It is only editable if "pending approval".
 *  - Each action sends the VERSION the person saw. If someone else changed it in the meantime, the
 *    server answers with a conflict: the latest version is reloaded and a notice is given (nothing is trampled).
 *  - "Approve" first saves pending changes and approves the resulting version.
 *  - The draft starts from the version seen on opening (`versionBase`). If someone else changes the
 *    publication while editing, a notice is given WITHOUT erasing what was written; on saving or approving the server
 *    detects the conflict and the latest version is loaded (the inbox then resets the draft).
 */
import { claveDeError } from "@/i18n/errores";
import { useEffect, useRef, useState } from "react";
import { CampoFechaHora } from "@/componentes/ui/CampoFechaHora";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { Modal } from "@/componentes/ui/Modal";
import { ModalConfirmar } from "@/componentes/ui/ModalConfirmar";
import { useConfirmaciones } from "@/componentes/cuenta/useConfirmaciones";
import { TextoNegrita } from "@/componentes/ui/TextoNegrita";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { useDatos } from "@/datos/fuente";
import { ErrorFuente } from "@/datos/errores";
import type { CambiosPublicacion, Publicacion } from "@/datos/tipos";
import { usePreferencias } from "@/i18n/proveedor";
import type { ClaveTexto } from "@/i18n/es";
import {
  MAX_CARACTERES,
  MAX_HASHTAGS,
  contarHashtags,
  validarCambios,
} from "@/lib/reglasPublicacion";
import { contarMenciones, MAX_MENCIONES, validarMedio } from "@/lib/especificacionesInstagram";
import { formatearFechaHora, inputLocalAIso, isoAInputLocal } from "@/lib/zonaHoraria";
import { useBandeja } from "./ProveedorBandeja";
import { useCuando } from "./useCuando";
import { MotivoRechazo, useMotivoRechazo } from "./MotivoRechazo";
import { VistaPreviaIG } from "./VistaPreviaIG";

/** "1080×1350 px · 1.2 MB · 12.4 s · 30 fps" from what the server measured. */
function medidasDe(m: Record<string, string | number | boolean>): string {
  const partes: string[] = [];
  if (m.width !== undefined && m.height !== undefined) partes.push(`${m.width}×${m.height} px`);
  if (m.size_mb !== undefined) partes.push(`${m.size_mb} MB`);
  if (m.duration_s !== undefined) partes.push(`${m.duration_s} s`);
  if (m.fps !== undefined) partes.push(`${m.fps} fps`);
  if (m.video_codec !== undefined) partes.push(String(m.video_codec));
  return partes.join(" · ");
}

/** Notice the inbox shows above the detail (errors and conflicts). */
export interface AlertaBandeja {
  tipo: "err" | "warn" | "info";
  clave: ClaveTexto;
}

interface Props {
  publicacion: Publicacion;
  onAlerta: (alerta: AlertaBandeja | null) => void;
  /** Asks the inbox to create this detail anew with the latest data (clean draft). */
  onReiniciar: () => void;
  /** Called after undoing the approval or reopening a rejection: the inbox shows it in "Pending". */
  onDevuelta: (id: string) => void;
  /** Called after taking it out of the trash: the inbox shows it in the tab it belongs to. */
  onRestaurada: (publicacion: Publicacion) => void;
}

export function DetallePublicacion({
  publicacion: p,
  onAlerta,
  onReiniciar,
  onDevuelta,
  onRestaurada,
}: Props) {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const cuando = useCuando();
  const { reemplazar, recargar, quitar } = useBandeja();

  // Is a second confirmation asked when sending to the trash? (the person's preference)
  const { pedir, noVolverAPreguntar } = useConfirmaciones();

  // Automatic deletion period of the trash (only needed if this publication is in it).
  const [diasPapelera, setDiasPapelera] = useState<number | null>(null);
  const enPapelera = p.enPapelera !== undefined;
  useEffect(() => {
    if (!enPapelera) return;
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setDiasPapelera(a.diasPapelera))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos, enPapelera]);

  // What is in the trash is not edited.
  const editable = p.estado === "pending_approval" && !p.enPapelera;
  // Version the person is seeing and editing on (it does not change even if another arrives in real time).
  const [versionBase] = useState(p.version);
  const cambioAjeno = p.version !== versionBase;

  // Draft: what the person writes (starting from what is stored on the server).
  const [texto, setTexto] = useState(p.texto ?? "");
  const [textoAlt, setTextoAlt] = useState(p.textoAlt ?? "");
  const [fecha, setFecha] = useState(isoAInputLocal(p.publicarEn));
  const [ocupado, setOcupado] = useState(false);
  const [modalRechazo, setModalRechazo] = useState(false);
  const [modalPapelera, setModalPapelera] = useState(false);
  const [modalPublicarYa, setModalPublicarYa] = useState(false);
  // Reschedule a rejected one (e.g. expired): proposes tomorrow at the same time, or the date it had if it is still in the future.
  const [fechaReprog, setFechaReprog] = useState(() =>
    isoAInputLocal(
      new Date(
        Math.max(
          Date.parse(p.publicarEn),
          Date.now() + 24 * 3_600_000 * (p.estado === "rejected" ? 1 : 0),
        ),
      ).toISOString(),
    ),
  );
  const [modalEliminar, setModalEliminar] = useState(false);
  const rechazo = useMotivoRechazo();

  const hashtags = contarHashtags(texto);
  const menciones = contarMenciones(texto);
  // Brings the view to the text area and gives it focus (the preview's pencil, when the form is below).
  const areaTexto = useRef<HTMLTextAreaElement>(null);
  const llevarAlTexto = () => {
    const sinMovimiento =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.getAttribute("data-motion") === "reduce";
    areaTexto.current?.scrollIntoView?.({
      block: "center",
      behavior: sinMovimiento ? "auto" : "smooth",
    });
    areaTexto.current?.focus({ preventScroll: true });
  };
  // What Instagram will accept: the media's type and address are checked (the file is inspected by the MCP).
  const problemasMedio = validarMedio(p.medio);
  // What the server measured on inspecting the file: if it says no, it cannot be approved either.
  const comprobacion = p.comprobacionMedio;
  const problemasServidor = comprobacion && !comprobacion.ok ? comprobacion.problemas : [];
  const medioValido = problemasMedio.length === 0 && problemasServidor.length === 0;

  /** Changes compared with what is stored, already validated. Returns null if something is invalid (and warns). */
  function prepararCambios(): CambiosPublicacion | null {
    const cambios: CambiosPublicacion = {};
    if (texto !== (p.texto ?? "")) cambios.texto = texto;
    if (textoAlt !== (p.textoAlt ?? "")) cambios.textoAlt = textoAlt;
    if (fecha !== isoAInputLocal(p.publicarEn)) {
      const iso = inputLocalAIso(fecha);
      if (!iso) {
        onAlerta({ tipo: "err", clave: "errDate" });
        return null;
      }
      cambios.publicarEn = iso;
    }
    const problemas = validarCambios(p.medio.tipo, cambios);
    if (problemas.length > 0) {
      if (problemas.some((x) => x.campo === "publicarEn"))
        onAlerta({ tipo: "err", clave: "errDateWindow" });
      else avisar(t("limitsToast"));
      return null;
    }
    return cambios;
  }

  // "Save" only lights up if there is something different from what is stored (text, alternative text or date).
  const sinCambios =
    texto === (p.texto ?? "") &&
    textoAlt === (p.textoAlt ?? "") &&
    fecha === isoAInputLocal(p.publicarEn);

  /** Asks the server for THIS publication again (after a conflict) and replaces it. */
  function recargarEsta() {
    datos.bandeja
      .obtener(p.id)
      .then((ultima) => {
        reemplazar(ultima);
        onReiniciar();
      })
      .catch(() => recargar());
  }

  /** Translates a data-source error into an understandable notice. */
  function manejarError(err: unknown) {
    if (!(err instanceof ErrorFuente)) return onAlerta({ tipo: "err", clave: claveDeError(err) });
    switch (err.codigo) {
      case "version":
        recargarEsta();
        return onAlerta({ tipo: "warn", clave: "conflictChanged" });
      case "estado":
        recargarEsta();
        return onAlerta({ tipo: "err", clave: "errState" });
      case "fecha_proxima":
        return onAlerta({ tipo: "err", clave: "errTooSoon" });
      case "medio_no_aceptado":
        return onAlerta({ tipo: "err", clave: "errMediaNotAccepted" });
      case "validacion":
        return avisar(t("limitsToast"));
      case "no_existe":
        recargar();
        return onAlerta({ tipo: "err", clave: "errNotFound" });
      default:
        return onAlerta({ tipo: "err", clave: claveDeError(err) });
    }
  }

  /** Runs an action with the "busy" state and the common error handling. */
  async function ejecutar(accion: () => Promise<void>) {
    onAlerta(null);
    setOcupado(true);
    try {
      await accion();
    } catch (err) {
      manejarError(err);
    } finally {
      setOcupado(false);
    }
  }

  const guardar = () =>
    ejecutar(async () => {
      const cambios = prepararCambios();
      if (!cambios) return;
      if (Object.keys(cambios).length === 0) return avisar(t("noChanges"));
      const nueva = await datos.bandeja.editar(p.id, versionBase, cambios);
      reemplazar(nueva);
      onReiniciar();
      avisar(t("savedToast", { v: nueva.version }));
    });

  const aprobar = (ahora: boolean) =>
    ejecutar(async () => {
      if (!medioValido) return; // defence: the buttons are already disabled
      const cambios = prepararCambios();
      if (!cambios) return;
      // First pending changes are saved (if any) and the resulting version is approved.
      let version = versionBase;
      if (Object.keys(cambios).length > 0) {
        const editada = await datos.bandeja.editar(p.id, version, cambios);
        reemplazar(editada);
        version = editada.version;
      }
      const aprobada = await datos.bandeja.aprobar(p.id, version, { ahora });
      reemplazar(aprobada);
      onReiniciar();
      avisar(t(ahora ? "approvedNow" : "approvedQueue"));
    });

  /** Step back: the approved (queued) publication goes back to "pending approval". */
  const deshacer = () =>
    ejecutar(async () => {
      const devuelta = await datos.bandeja.deshacerAprobacion(p.id, versionBase);
      reemplazar(devuelta);
      onReiniciar();
      onDevuelta(devuelta.id);
      avisar(t("undoToast"));
    });

  /**
   * "Publish now" from the queue. Only the panel decides: the approval is undone and approved again with
   * "publish now" (two administration API steps, which the agent cannot use). If the second fails,
   * the publication stays "pending approval": it never goes out without an explicit action by the person.
   */
  const publicarYa = () =>
    ejecutar(async () => {
      const devuelta = await datos.bandeja.deshacerAprobacion(p.id, versionBase);
      reemplazar(devuelta);
      try {
        const aprobada = await datos.bandeja.aprobar(p.id, devuelta.version, { ahora: true });
        setModalPublicarYa(false);
        reemplazar(aprobada);
        onReiniciar();
        avisar(t("approvedNow"));
      } catch (err) {
        // It ended up "pending approval" (editable): it is shown there with the failure reason.
        setModalPublicarYa(false);
        onReiniciar();
        onDevuelta(devuelta.id);
        manejarError(err);
        avisar(t("publishNowPartial"));
      }
    });

  /** Retries a FAILED one: it goes back to "pending approval", without the error. It publishes nothing. */
  const reintentar = () =>
    ejecutar(async () => {
      const devuelta = await datos.bandeja.reintentar(p.id, versionBase);
      reemplazar(devuelta);
      onReiniciar();
      onDevuelta(devuelta.id); // shown in "Pending" to review and approve it
      avisar(t("retryPostToast"));
    });

  /**
   * Reschedules a rejected one (typically one that expired without approval) in a single step: it reopens it, sets the
   * new date and, if requested, approves it for the queue. They are calls that already exist (`reopen`, `PATCH`, `approve`);
   * if one fails halfway, it stays "pending approval" (editable), never published without an order.
   */
  const reprogramar = (aCola: boolean) =>
    ejecutar(async () => {
      const iso = inputLocalAIso(fechaReprog);
      if (!iso) return onAlerta({ tipo: "err", clave: "errDate" });
      if (validarCambios(p.medio.tipo, { publicarEn: iso }).length > 0)
        return onAlerta({ tipo: "err", clave: "errDateWindow" });
      let actual = await datos.bandeja.reabrir(p.id, versionBase);
      reemplazar(actual);
      try {
        actual = await datos.bandeja.editar(p.id, actual.version, { publicarEn: iso });
        reemplazar(actual);
        if (aCola) {
          actual = await datos.bandeja.aprobar(p.id, actual.version, { ahora: false });
          reemplazar(actual);
        }
      } catch (err) {
        // It ended up "pending approval" (editable): it is shown there with the failure reason.
        onReiniciar();
        onDevuelta(actual.id);
        manejarError(err);
        avisar(t("reprogPartial"));
        return;
      }
      onReiniciar();
      if (!aCola) onDevuelta(actual.id);
      avisar(t(aCola ? "reprogQueueToast" : "reprogPendingToast"));
    });

  /** Step back from the rejection: the publication goes back to "pending approval", without the previous reason. */
  const reabrir = () =>
    ejecutar(async () => {
      const devuelta = await datos.bandeja.reabrir(p.id, versionBase);
      reemplazar(devuelta);
      onReiniciar();
      onDevuelta(devuelta.id); // shown in "Pending" so it can be corrected and approved
      avisar(t("reopenedToast"));
    });

  /** Sends the publication to the trash (it can be restored). */
  const aPapelera = () =>
    ejecutar(async () => {
      const enPapelera = await datos.bandeja.enviarAPapelera(p.id, versionBase);
      setModalPapelera(false);
      reemplazar(enPapelera);
      onReiniciar(); // the detail starts from the new version
      avisar(t("trashedToast"));
    });

  /** Takes the publication out of the trash. If it was queued, it returns as "pending approval". */
  const restaurar = () =>
    ejecutar(async () => {
      const estabaEnCola = p.enPapelera?.estadoAnterior === "pending";
      const restaurada = await datos.bandeja.restaurar(p.id, versionBase);
      reemplazar(restaurada);
      onReiniciar(); // the detail starts from the new version (otherwise it would give a false conflict)
      onRestaurada(restaurada);
      avisar(t(estabaEnCola ? "restoredPendingToast" : "restoredToast"));
    });

  /** Deletes the publication FOR GOOD (only from the trash). */
  const eliminar = () =>
    ejecutar(async () => {
      await datos.bandeja.eliminarDefinitivamente(p.id, versionBase);
      setModalEliminar(false);
      quitar(p.id);
      avisar(t("deletedToast"));
    });

  const rechazar = () =>
    ejecutar(async () => {
      if (!rechazo.motivo) return avisar(t("reasonReq"));
      const rechazada = await datos.bandeja.rechazar(p.id, versionBase, rechazo.motivo);
      setModalRechazo(false);
      rechazo.reiniciar();
      reemplazar(rechazada);
      onReiniciar();
      avisar(t("rejectedToast"));
    });

  return (
    <div className="detail">
      <VistaPreviaIG
        publicacion={p}
        texto={texto}
        {...(editable ? { onEditar: llevarAlTexto } : {})}
      />

      <div className="form">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 8,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <div>
            <Etiqueta estado={p.estado}>{t(`st_${p.estado}` as const)}</Etiqueta>{" "}
            <span className="muted small mono">
              {p.id} · v{p.version}
            </span>
          </div>
          <span className="muted small">
            <TextoNegrita texto={t("proposedBy", { when: cuando(p.creadaEn) })} />
          </span>
        </div>

        {editable && cambioAjeno && (
          <Alerta tipo="warn" style={{ margin: 0 }}>
            {t("changedLive")}
          </Alerta>
        )}

        {/* If the media breaks what Instagram accepts, it cannot be approved (it would be published at its time and fail). */}
        {editable && !medioValido && (
          <Alerta tipo="err" style={{ margin: 0 }}>
            <b>{t("mediaBlockedTitle")}</b>
            <ul style={{ margin: "6px 0", paddingLeft: 18 }}>
              {problemasMedio.map((x) => (
                <li key={x.clave}>{t(x.clave, x.variables)}</li>
              ))}
              {/* Server messages (in Spanish): they come from the real file inspection. */}
              {problemasServidor.map((x) => (
                <li key={x.codigo}>{x.mensaje}</li>
              ))}
            </ul>
            <span className="small">{t("mediaBlockedHelp")}</span>
          </Alerta>
        )}

        {(p.estado === "rejected" || p.estado === "failed") && (
          <Alerta tipo="err" style={{ margin: 0 }}>
            <b>{p.estado === "rejected" ? t("rejReason") : t("errorLbl")}:</b>{" "}
            {p.rechazoMotivo ?? p.error}
          </Alerta>
        )}

        <AreaTexto
          ref={areaTexto}
          editable={editable}
          etiqueta={t("caption")}
          value={texto}
          disabled={!editable}
          onChange={(e) => setTexto(e.target.value)}
          pie={
            <>
              <span className={texto.length > MAX_CARACTERES ? "over" : ""}>
                {t("chars", { n: texto.length })}
              </span>
              <span className={hashtags > MAX_HASHTAGS ? "over" : ""}>
                {t("tags", { n: hashtags })}
              </span>
              {menciones > MAX_MENCIONES && <span className="over">{t("tooManyMentions")}</span>}
            </>
          }
        />
        {p.medio.tipo === "IMAGE" && (
          <Campo
            editable={editable}
            etiqueta={t("altText")}
            ayuda={t("altHint")}
            value={textoAlt}
            disabled={!editable}
            onChange={(e) => setTextoAlt(e.target.value)}
          />
        )}
        <CampoFechaHora
          editable={editable}
          etiqueta={t("pubDate")}
          value={fecha}
          disabled={!editable}
          onChange={(e) => setFecha(e.target.value)}
          ayuda={t("dateHint")}
        />
        <Campo etiqueta={t("mediaLbl")} value={p.medio.url} disabled readOnly />
        {p.medio.tipo === "REELS" && p.enFeed !== undefined && (
          <p className="small muted" data-testid="reel-feed">
            {t(p.enFeed ? "reelFeedYes" : "reelFeedNo")}
          </p>
        )}
        {comprobacion ? (
          <div className="small muted" data-testid="media-check">
            <b>{t("mediaChecked")}:</b> {medidasDe(comprobacion.medidas) || "—"}
            {comprobacion.avisos.length > 0 && (
              <ul style={{ margin: "4px 0", paddingLeft: 18 }}>
                {comprobacion.avisos.map((a) => (
                  <li key={a.codigo}>{a.mensaje}</li>
                ))}
              </ul>
            )}
            {comprobacion.sinVerificar.length > 0 && (
              <div>{t("mediaUnverified", { lista: comprobacion.sinVerificar.join(", ") })}</div>
            )}
          </div>
        ) : (
          editable && <p className="small muted">{t("mediaNotChecked")}</p>
        )}

        {p.ediciones.length > 0 && (
          <div>
            <h3>{t("editHistory")}</h3>
            <ul className="timeline">
              {p.ediciones.map((e, i) => (
                <li key={i}>
                  {formatearFechaHora(e.cuando, idioma)} — {t("editedByN", { quien: e.quien })}
                </li>
              ))}
            </ul>
          </div>
        )}

        {editable && (
          <div className="actions">
            <Boton onClick={guardar} disabled={ocupado || sinCambios}>
              {t("save")}
            </Boton>
            <Boton variante="danger" onClick={() => setModalRechazo(true)} disabled={ocupado}>
              {t("reject")}
            </Boton>
            <Boton alFinal onClick={() => aprobar(true)} disabled={ocupado || !medioValido}>
              {t("approveNow")}
            </Boton>
            <Boton
              variante="primary"
              onClick={() => aprobar(false)}
              disabled={ocupado || !medioValido}
            >
              {t("approve")}
            </Boton>
          </div>
        )}
      </div>

      {/* Already approved and queued: it can still be undone. Once it starts being published, no longer. */}
      {p.estado === "pending" && !p.enPapelera && (
        <div style={{ gridColumn: "1 / -1" }}>
          <div className="actions">
            <Boton onClick={deshacer} disabled={ocupado}>
              {t("undoApproval")}
            </Boton>
            <Boton
              variante="primary"
              alFinal
              onClick={() => setModalPublicarYa(true)}
              disabled={ocupado}
            >
              {t("publishNow")}
            </Boton>
          </div>
        </div>
      )}
      {p.estado === "processing" && <Alerta tipo="warn">{t("undoTooLate")}</Alerta>}

      {/* Rejected (and outside the trash): in case it was rejected by mistake, it goes back to "pending approval". */}
      {p.estado === "rejected" && !p.enPapelera && (
        <div style={{ gridColumn: "1 / -1" }}>
          <CampoFechaHora
            etiqueta={t("reprogDate")}
            value={fechaReprog}
            onChange={(e) => setFechaReprog(e.target.value)}
            ayuda={t("reprogHint")}
          />
          <div className="actions">
            <Boton onClick={reabrir} disabled={ocupado}>
              {t("reopen")}
            </Boton>
            <Boton alFinal onClick={() => reprogramar(false)} disabled={ocupado}>
              {t("reprogToPending")}
            </Boton>
            <Boton
              variante="primary"
              onClick={() => reprogramar(true)}
              disabled={ocupado || !medioValido}
            >
              {t("reprogToQueue")}
            </Boton>
          </div>
        </div>
      )}

      {/* Failed (and outside the trash): a person decides whether to retry; it is never repeated by itself. */}
      {p.estado === "failed" && !p.enPapelera && (
        <div style={{ gridColumn: "1 / -1" }}>
          <Alerta tipo="warn" style={{ margin: "0 0 8px" }}>
            {t("retryWarn")}
          </Alerta>
          <div className="actions">
            <Boton variante="primary" onClick={reintentar} disabled={ocupado}>
              {t("retry")}
            </Boton>
          </div>
        </div>
      )}

      {/* Trash: send to it (any state but "publishing") or, if already there, restore / delete for good. */}
      {p.enPapelera ? (
        <div style={{ gridColumn: "1 / -1" }}>
          <Alerta tipo="warn">
            {t("inTrashNote", {
              desde: formatearFechaHora(p.enPapelera.desde, idioma),
              estado: t(`st_${p.enPapelera.estadoAnterior}` as const),
            })}
            {/* When it is deleted by itself, according to the period the person chose (default 30 days). */}
            {diasPapelera !== null && (
              <>
                {" "}
                {t("inTrashDelete", {
                  hasta: formatearFechaHora(
                    new Date(
                      new Date(p.enPapelera.desde).getTime() + diasPapelera * 86_400_000,
                    ).toISOString(),
                    idioma,
                  ),
                })}
              </>
            )}
          </Alerta>
          <div className="actions">
            <Boton variante="danger" onClick={() => setModalEliminar(true)} disabled={ocupado}>
              {t("deleteForever")}
            </Boton>
            <Boton variante="primary" alFinal onClick={restaurar} disabled={ocupado}>
              {t("restore")}
            </Boton>
          </div>
        </div>
      ) : (
        p.estado !== "processing" && (
          <div style={{ gridColumn: "1 / -1" }}>
            <div className="actions">
              <Boton
                variante="danger"
                onClick={() => (pedir("enviarAPapelera") ? setModalPapelera(true) : aPapelera())}
                disabled={ocupado}
              >
                {t("sendToTrash")}
              </Boton>
            </div>
          </div>
        )
      )}

      {/* Publish now: it always asks for confirmation (it cannot be undone and offers no "Do not show again"). */}
      <ModalConfirmar
        abierto={modalPublicarYa}
        titulo={t("publishNowTitle")}
        textoAccion={t("publishNow")}
        ocupado={ocupado}
        conCasilla={false}
        onCerrar={() => setModalPublicarYa(false)}
        onConfirmar={publicarYa}
      >
        <p className="small">{t("publishNowText")}</p>
      </ModalConfirmar>

      {/* Second confirmation on sending to the trash; the checkbox disables it (remembered in the settings). */}
      <ModalConfirmar
        abierto={modalPapelera}
        titulo={t("trashTitle")}
        textoAccion={t("sendToTrash")}
        ocupado={ocupado}
        onCerrar={() => setModalPapelera(false)}
        onConfirmar={(noVolver) => {
          if (noVolver) void noVolverAPreguntar("enviarAPapelera");
          aPapelera();
        }}
      >
        <p className="small">{t("trashText")}</p>
        {p.estado === "pending" && <Alerta tipo="warn">{t("trashNotePending")}</Alerta>}
        {p.estado === "published" && <Alerta tipo="warn">{t("trashNotePublished")}</Alerta>}
      </ModalConfirmar>

      <Modal
        abierto={modalEliminar}
        titulo={t("deleteTitle")}
        onCerrar={() => setModalEliminar(false)}
      >
        <p className="small">{t("deleteText")}</p>
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton onClick={() => setModalEliminar(false)}>{t("cancel")}</Boton>
          <Boton variante="danger" alFinal onClick={eliminar} disabled={ocupado}>
            {t("deleteForever")}
          </Boton>
        </div>
      </Modal>

      <Modal abierto={modalRechazo} titulo={t("rjTitle")} onCerrar={() => setModalRechazo(false)}>
        <p className="muted small">{t("rjText")}</p>
        <MotivoRechazo estado={rechazo} />
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton onClick={() => setModalRechazo(false)}>{t("cancel")}</Boton>
          <Boton variante="danger" alFinal onClick={rechazar} disabled={ocupado}>
            {t("reject")}
          </Boton>
        </div>
      </Modal>
    </div>
  );
}
