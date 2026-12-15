"use client";

/**
 * Detalle de una publicación: vista previa, formulario de edición (texto, texto alternativo y
 * fecha), historial de ediciones y acciones (guardar, rechazar, aprobar).
 *
 * Reglas importantes:
 *  - Solo se edita si está «pendiente de aprobación».
 *  - Cada acción manda la VERSIÓN que la persona vio. Si otra persona la cambió mientras tanto, el
 *    servidor responde con un conflicto: se recarga la última versión y se avisa (nada se pisa).
 *  - «Aprobar» guarda antes los cambios pendientes y aprueba la versión resultante.
 *  - El borrador parte de la versión que se vio al abrir (`versionBase`). Si otra persona cambia la
 *    publicación mientras se edita, se avisa SIN borrar lo escrito; al guardar o aprobar el servidor
 *    detecta el conflicto y se carga la última versión (la bandeja reinicia entonces el borrador).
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
  MAX_MOTIVO,
  contarHashtags,
  validarCambios,
} from "@/lib/reglasPublicacion";
import { contarMenciones, MAX_MENCIONES, validarMedio } from "@/lib/especificacionesInstagram";
import { formatearFechaHora, inputLocalAIso, isoAInputLocal } from "@/lib/zonaHoraria";
import { useBandeja } from "./ProveedorBandeja";
import { useCuando } from "./useCuando";
import { VistaPreviaIG } from "./VistaPreviaIG";

/** «1080×1350 px · 1.2 MB · 12.4 s · 30 fps» a partir de lo que midió el servidor. */
function medidasDe(m: Record<string, string | number | boolean>): string {
  const partes: string[] = [];
  if (m.width !== undefined && m.height !== undefined) partes.push(`${m.width}×${m.height} px`);
  if (m.size_mb !== undefined) partes.push(`${m.size_mb} MB`);
  if (m.duration_s !== undefined) partes.push(`${m.duration_s} s`);
  if (m.fps !== undefined) partes.push(`${m.fps} fps`);
  if (m.video_codec !== undefined) partes.push(String(m.video_codec));
  return partes.join(" · ");
}

/** Aviso que la bandeja muestra sobre el detalle (errores y conflictos). */
export interface AlertaBandeja {
  tipo: "err" | "warn" | "info";
  clave: ClaveTexto;
}

interface Props {
  publicacion: Publicacion;
  onAlerta: (alerta: AlertaBandeja | null) => void;
  /** Pide a la bandeja crear de nuevo este detalle con los datos más recientes (borrador limpio). */
  onReiniciar: () => void;
  /** Se llama tras deshacer la aprobación o reabrir un rechazo: la bandeja la muestra en «Pendientes». */
  onDevuelta: (id: string) => void;
  /** Se llama tras sacarla de la papelera: la bandeja la muestra en la pestaña que le corresponda. */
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

  // ¿Se pide segunda confirmación al enviar a la papelera? (preferencia de la persona)
  const { pedir, noVolverAPreguntar } = useConfirmaciones();

  // Plazo de borrado automático de la papelera (solo hace falta si esta publicación está en ella).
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

  // Lo que está en la papelera no se edita.
  const editable = p.estado === "pending_approval" && !p.enPapelera;
  // Versión que la persona está viendo y sobre la que edita (no cambia aunque llegue otra por tiempo real).
  const [versionBase] = useState(p.version);
  const cambioAjeno = p.version !== versionBase;

  // Borrador: lo que la persona escribe (parte de lo guardado en el servidor).
  const [texto, setTexto] = useState(p.texto ?? "");
  const [textoAlt, setTextoAlt] = useState(p.textoAlt ?? "");
  const [fecha, setFecha] = useState(isoAInputLocal(p.publicarEn));
  const [ocupado, setOcupado] = useState(false);
  const [modalRechazo, setModalRechazo] = useState(false);
  const [modalPapelera, setModalPapelera] = useState(false);
  const [modalPublicarYa, setModalPublicarYa] = useState(false);
  // Reprogramar una rechazada (p. ej. caducada): propone mañana a la misma hora, o la fecha que ya tenía si sigue en el futuro.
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
  const [motivo, setMotivo] = useState("");

  const hashtags = contarHashtags(texto);
  const menciones = contarMenciones(texto);
  // Lleva la vista al área del texto y le da el foco (el lápiz de la vista previa, cuando el formulario queda debajo).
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
  // Lo que Instagram aceptará: se comprueba el tipo y la dirección del medio (el archivo lo inspecciona el MCP).
  const problemasMedio = validarMedio(p.medio);
  // Lo que midió el servidor al inspeccionar el archivo (MCP-10): si dice que no, tampoco se puede aprobar.
  const comprobacion = p.comprobacionMedio;
  const problemasServidor = comprobacion && !comprobacion.ok ? comprobacion.problemas : [];
  const medioValido = problemasMedio.length === 0 && problemasServidor.length === 0;

  /** Cambios respecto a lo guardado, ya validados. Devuelve null si algo no es válido (y avisa). */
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

  // «Guardar» solo se enciende si hay algo distinto de lo guardado (texto, texto alternativo o fecha).
  const sinCambios =
    texto === (p.texto ?? "") &&
    textoAlt === (p.textoAlt ?? "") &&
    fecha === isoAInputLocal(p.publicarEn);

  /** Vuelve a pedir ESTA publicación al servidor (tras un conflicto) y la sustituye. */
  function recargarEsta() {
    datos.bandeja
      .obtener(p.id)
      .then((ultima) => {
        reemplazar(ultima);
        onReiniciar();
      })
      .catch(() => recargar());
  }

  /** Traduce un error de la fuente de datos en un aviso comprensible. */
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

  /** Ejecuta una acción con el estado «ocupado» y el tratamiento de errores común. */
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
      if (!medioValido) return; // defensa: los botones ya están desactivados
      const cambios = prepararCambios();
      if (!cambios) return;
      // Primero se guardan los cambios pendientes (si los hay) y se aprueba la versión resultante.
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

  /** Vuelta atrás: la publicación aprobada (en cola) vuelve a «pendiente de aprobación». */
  const deshacer = () =>
    ejecutar(async () => {
      const devuelta = await datos.bandeja.deshacerAprobacion(p.id, versionBase);
      reemplazar(devuelta);
      onReiniciar();
      onDevuelta(devuelta.id);
      avisar(t("undoToast"));
    });

  /**
   * «Publicar ya» desde la cola. Solo el panel decide: se deshace la aprobación y se vuelve a aprobar con
   * «publicar ya» (dos pasos de la API de administración, que el agente no puede usar). Si falla el segundo,
   * la publicación se queda en «pendiente de aprobación»: jamás sale sin una acción explícita de la persona.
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
        // Quedó «pendiente de aprobación» (editable): se enseña allí con el motivo del fallo.
        setModalPublicarYa(false);
        onReiniciar();
        onDevuelta(devuelta.id);
        manejarError(err);
        avisar(t("publishNowPartial"));
      }
    });

  /** Reintenta una FALLIDA: vuelve a «pendiente de aprobación», sin el error (MCP-11). No publica nada. */
  const reintentar = () =>
    ejecutar(async () => {
      const devuelta = await datos.bandeja.reintentar(p.id, versionBase);
      reemplazar(devuelta);
      onReiniciar();
      onDevuelta(devuelta.id); // se muestra en «Pendientes» para revisarla y aprobarla
      avisar(t("retryPostToast"));
    });

  /**
   * Reprograma una rechazada (típicamente, una que caducó sin aprobarse) en un solo paso: la reabre, le pone la
   * fecha nueva y, si se pide, la aprueba para la cola. Son llamadas que ya existen (`reopen`, `PATCH`, `approve`);
   * si alguna falla a medias, queda en «pendiente de aprobación» (editable), nunca publicada sin una orden.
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
        // Quedó «pendiente de aprobación» (editable): se enseña allí con el motivo del fallo.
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

  /** Vuelta atrás del rechazo: la publicación vuelve a «pendiente de aprobación», sin el motivo anterior. */
  const reabrir = () =>
    ejecutar(async () => {
      const devuelta = await datos.bandeja.reabrir(p.id, versionBase);
      reemplazar(devuelta);
      onReiniciar();
      onDevuelta(devuelta.id); // se muestra en «Pendientes» para poder corregirla y aprobarla
      avisar(t("reopenedToast"));
    });

  /** Envía la publicación a la papelera (se puede restaurar). */
  const aPapelera = () =>
    ejecutar(async () => {
      const enPapelera = await datos.bandeja.enviarAPapelera(p.id, versionBase);
      setModalPapelera(false);
      reemplazar(enPapelera);
      onReiniciar(); // el detalle parte de la versión nueva
      avisar(t("trashedToast"));
    });

  /** Saca la publicación de la papelera. Si estaba en cola, vuelve como «pendiente de aprobación». */
  const restaurar = () =>
    ejecutar(async () => {
      const estabaEnCola = p.enPapelera?.estadoAnterior === "pending";
      const restaurada = await datos.bandeja.restaurar(p.id, versionBase);
      reemplazar(restaurada);
      onReiniciar(); // el detalle parte de la versión nueva (si no, daría un falso conflicto)
      onRestaurada(restaurada);
      avisar(t(estabaEnCola ? "restoredPendingToast" : "restoredToast"));
    });

  /** Elimina la publicación PARA SIEMPRE (solo desde la papelera). */
  const eliminar = () =>
    ejecutar(async () => {
      await datos.bandeja.eliminarDefinitivamente(p.id, versionBase);
      setModalEliminar(false);
      quitar(p.id);
      avisar(t("deletedToast"));
    });

  const rechazar = () =>
    ejecutar(async () => {
      if (!motivo.trim()) return avisar(t("reasonReq"));
      const rechazada = await datos.bandeja.rechazar(p.id, versionBase, motivo);
      setModalRechazo(false);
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

        {/* Si el medio incumple lo que Instagram acepta, no se puede aprobar (se publicaría a su hora y fallaría). */}
        {editable && !medioValido && (
          <Alerta tipo="err" style={{ margin: 0 }}>
            <b>{t("mediaBlockedTitle")}</b>
            <ul style={{ margin: "6px 0", paddingLeft: 18 }}>
              {problemasMedio.map((x) => (
                <li key={x.clave}>{t(x.clave, x.variables)}</li>
              ))}
              {/* Mensajes del servidor (en español): salen de la inspección del archivo real. */}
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

      {/* Ya aprobada y en cola: aún se puede deshacer. Una vez que empieza a publicarse, ya no. */}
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

      {/* Rechazada (y fuera de la papelera): por si se rechazó sin querer, vuelve a «pendiente de aprobación». */}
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

      {/* Fallida (y fuera de la papelera): una persona decide si se vuelve a intentar; nunca se repite sola. */}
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

      {/* Papelera: enviar a ella (cualquier estado menos «publicando») o, si ya está, restaurar / eliminar para siempre. */}
      {p.enPapelera ? (
        <div style={{ gridColumn: "1 / -1" }}>
          <Alerta tipo="warn">
            {t("inTrashNote", {
              desde: formatearFechaHora(p.enPapelera.desde, idioma),
              estado: t(`st_${p.enPapelera.estadoAnterior}` as const),
            })}
            {/* Cuándo se elimina sola, según el plazo que eligió la persona (por defecto 30 días). */}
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

      {/* Publicar ya: siempre pide confirmación (no se puede deshacer y no ofrece «No volver a mostrar»). */}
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

      {/* Segunda confirmación al enviar a la papelera; la casilla la desactiva (se recuerda en los ajustes). */}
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
        <AreaTexto
          etiqueta={t("rjLabel")}
          maxLength={MAX_MOTIVO}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          style={{ minHeight: 90 }}
        />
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
