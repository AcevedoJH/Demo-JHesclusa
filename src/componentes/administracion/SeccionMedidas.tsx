"use client";

/**
 * «Medidas sobre la cuenta» dentro de la ficha de una persona (doc 11 §12). El titular las tiene todas; un delegado con
 * «gestionar» en Usuarios solo suspende y reactiva cuentas normales (bloquear, borrar y conservar evidencia: titular).
 * Carga la ficha (historial de medidas y declaraciones recibidas), enseña el estado y ofrece SOLO las medidas que
 * tienen sentido en cada estado (el servidor lo vuelve a comprobar):
 *   activa → suspender · bloquear (rojo)   |   suspendida → reactivar · bloquear   |   bloqueada → reactivar · borrar
 */
import { useEffect, useId, useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { useAviso } from "@/componentes/ui/Avisos";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { useDatos } from "@/datos/fuente";
import { useUsuarioActual } from "@/datos/sesion";
import { cumple } from "@/lib/permisos";
import {
  MOTIVOS_CONSERVACION,
  type FichaUsuario,
  type MedidaHistorial,
  type MotivoConservacion,
  type ResultadoMedida,
  type TipoMedida,
  type UsuarioListado,
} from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { claveDeCategoria } from "@/lib/categoriasModeracion";
import { fechaEnZona } from "@/lib/fechas";
import { ModalMedida } from "./ModalMedida";

const NOMBRE_MEDIDA: Record<TipoMedida, ClaveTexto> = {
  suspend: "msmSuspend",
  reactivate: "msmReactivate",
  block: "msmBlock",
  delete: "msmDelete",
};

interface Props {
  usuario: UsuarioListado;
  /** Se llama tras aplicar una medida (para que la lista de cuentas se ponga al día). */
  onMedida: (id: string, resultado: ResultadoMedida) => void;
  /** Se llama tras revisar una señal de evasión, con las que quedan pendientes. */
  onSenales: (id: string, pendientes: number) => void;
}

export function SeccionMedidas({ usuario, onMedida, onSenales }: Props) {
  const { t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const [ficha, setFicha] = useState<FichaUsuario | null>(null);
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [medida, setMedida] = useState<TipoMedida | null>(null);
  const [recarga, setRecarga] = useState(0);
  // Quién mira: el titular puede todo; un delegado con «gestionar» en Usuarios solo suspende y reactiva, y solo a
  // cuentas normales. Bloquear y borrar NUNCA se delegan (el servidor lo vuelve a comprobar).
  const yo = useUsuarioActual();
  const esTitular = yo?.rol === "owner";
  const puedeSuspender = !!yo && cumple(yo, "users_manage");

  useEffect(() => {
    let activo = true;
    datos.usuarios
      .ficha(usuario.id)
      .then((f) => {
        if (activo) setFicha(f);
      })
      .catch((err) => {
        if (activo) setError(claveDeError(err));
      });
    return () => {
      activo = false;
    };
  }, [datos, usuario.id, recarga]);

  if (error) return <Alerta tipo="err">{t(error)}</Alerta>;
  if (!ficha) return null;
  // No se ofrecen medidas sobre la propia cuenta del titular.
  if (ficha.esUno) return null;

  const estado = ficha.estado;
  const botones: { tipo: TipoMedida; peligro: boolean }[] =
    estado === "active"
      ? [
          { tipo: "suspend", peligro: false },
          { tipo: "block", peligro: true },
        ]
      : estado === "suspended"
        ? [
            { tipo: "reactivate", peligro: false },
            { tipo: "block", peligro: true },
          ]
        : [
            { tipo: "reactivate", peligro: false },
            { tipo: "delete", peligro: true },
          ];
  // Quien no es el titular: sin bloquear ni borrar y, si no puede actuar sobre esta cuenta, ningún botón.
  const ofrecidos = botones.filter(
    (b) =>
      esTitular ||
      (puedeSuspender && ficha.gestionable && (b.tipo === "suspend" || b.tipo === "reactivate")),
  );
  const clave: Record<TipoMedida, ClaveTexto> = {
    suspend: "msSuspend",
    reactivate: "msReactivate",
    block: "msBlock",
    delete: "msDelete",
  };

  return (
    <section aria-labelledby="ms-titulo" style={{ marginTop: 16 }}>
      <h3 id="ms-titulo" style={{ margin: "0 0 4px", fontSize: "1rem" }}>
        {t("msTitle")}
      </h3>
      <p className="small muted" style={{ margin: "0 0 8px" }}>
        {t("msIntro")}
      </p>
      <p style={{ margin: "0 0 8px" }}>
        <Etiqueta estado={estado === "active" ? "online" : "rejected"}>
          {t(
            estado === "active"
              ? "usrActive"
              : estado === "blocked"
                ? "usrBlocked"
                : "usrSuspended",
          )}
        </Etiqueta>{" "}
        <span className="small">{t("msWarnings", { n: ficha.avisos })}</span>
      </p>
      {ficha.avisoInactividadEn && (
        <p className="small">
          {t("msInactivityNotice", { fecha: ficha.avisoInactividadEn.slice(0, 10) })}
        </p>
      )}
      {!esTitular && puedeSuspender && ficha.gestionable && (
        <p className="small muted" style={{ margin: "0 0 8px" }}>
          {t("msOwnerOnly")}
        </p>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {ofrecidos.map((b) => (
          <Boton
            key={b.tipo}
            type="button"
            variante={b.peligro ? "danger" : "normal"}
            onClick={() => setMedida(b.tipo)}
          >
            {t(clave[b.tipo])}
          </Boton>
        ))}
      </div>

      {ficha.senales.length > 0 && (
        <section aria-labelledby="ev-titulo" data-testid="senales-evasion">
          <h4 id="ev-titulo" style={{ margin: "12px 0 4px", fontSize: ".95rem" }}>
            {t("evTitle")}
          </h4>
          <p className="small muted" style={{ margin: "0 0 4px" }}>
            {t("evIntro")}
          </p>
          {ficha.contextoSenales && (
            <ul
              className="small"
              data-testid="contexto-evasion"
              style={{ margin: "0 0 4px", paddingLeft: 18 }}
            >
              <li>
                {t(
                  ficha.contextoSenales.origenesDistintos > 1
                    ? "evCtxManySources"
                    : "evCtxOneSource",
                  { n: ficha.contextoSenales.origenesDistintos },
                )}
              </li>
              <li>
                {t(
                  ficha.contextoSenales.invitadaPorMi === null
                    ? "evCtxNoInvite"
                    : ficha.contextoSenales.invitadaPorMi
                      ? "evCtxInvitedMe"
                      : "evCtxInvitedOther",
                )}
              </li>
            </ul>
          )}
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
            {ficha.senales.map((s) => (
              <li key={s.id}>
                <b>{t(s.nivel === "exact" ? "evExact" : "evNetwork")}</b>{" "}
                {t(s.momento === "register" ? "evRegister" : "evLogin")} ·{" "}
                {fechaEnZona(new Date(s.creadaEn))} · {t(NOMBRE_MEDIDA[s.tipoMedida])} ·{" "}
                {t("evFrom", { id: s.cuentaOrigen })}
                {s.horasTrasMedida !== null && (
                  <>
                    {" · "}
                    {t(s.horasTrasMedida >= 0 ? "evAfter" : "evBefore", {
                      tiempo: tiempoLegible(Math.abs(s.horasTrasMedida)),
                    })}
                  </>
                )}{" "}
                {s.revisadaEn ? (
                  <Etiqueta estado="online">{t("evReviewed")}</Etiqueta>
                ) : (
                  <Boton
                    type="button"
                    pequeno
                    onClick={async () => {
                      try {
                        await datos.usuarios.revisarSenal(s.id);
                        avisar(t("evReviewedToast"));
                        setRecarga((n) => n + 1);
                        // La lista se entera de cuántas señales quedan sin revisar (para quitar la etiqueta).
                        onSenales(
                          usuario.id,
                          ficha.senales.filter((x) => !x.revisadaEn && x.id !== s.id).length,
                        );
                      } catch (err) {
                        setError(claveDeError(err));
                      }
                    }}
                  >
                    {t("evReview")}
                  </Boton>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <h4 style={{ margin: "12px 0 4px", fontSize: ".95rem" }}>{t("msHistory")}</h4>
      {ficha.medidas.length === 0 ? (
        <p className="small muted">{t("msHistNone")}</p>
      ) : (
        <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
          {ficha.medidas.map((m) => (
            <li key={m.id}>
              <b>{t(NOMBRE_MEDIDA[m.tipo])}</b> · {fechaEnZona(new Date(m.creadaEn))} · {t("msBy")}
              {m.categoria && <> · {t(claveDeCategoria(m.categoria))}</>}
              {esTitular && <Conservar medida={m} onCambio={() => setRecarga((n) => n + 1)} />}
            </li>
          ))}
        </ul>
      )}

      {ficha.declaraciones.length > 0 && (
        <>
          <h4 style={{ margin: "12px 0 4px", fontSize: ".95rem" }}>{t("msStatements")}</h4>
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
            {ficha.declaraciones.map((d) => (
              <li key={d.id}>
                {fechaEnZona(new Date(d.creadaEn))}:{" "}
                <span style={{ whiteSpace: "pre-wrap" }}>{d.texto}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <ModalMedida
        usuario={medida ? ficha : null}
        tipo={medida}
        onCerrar={() => setMedida(null)}
        onAplicada={(res) => {
          setMedida(null);
          onMedida(usuario.id, res);
          // La ficha se vuelve a pedir (nuevo estado, historial y botones).
          if (res.estado !== "deleted") setRecarga((n) => n + 1);
        }}
      />
    </section>
  );
}

const CLAVE_MOTIVO: Record<MotivoConservacion, ClaveTexto> = {
  possible_crime: "keepPossibleCrime",
  legal_request: "keepLegalRequest",
  court_order: "keepCourtOrder",
  ongoing_investigation: "keepInvestigation",
  other: "keepOther",
};

/**
 * Conservar una medida como evidencia (BE-14, doc 11 §12.4): no se purga a los 12 meses del levantamiento, ni el
 * historial de esa cuenta. Motivo de una lista cerrada; solo «Otro» pide escribir una nota.
 */
function Conservar({ medida, onCambio }: { medida: MedidaHistorial; onCambio: () => void }) {
  const { t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState<MotivoConservacion | "">("");
  const [nota, setNota] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const id = useId();

  async function accion(f: () => Promise<void>, aviso: ClaveTexto) {
    setError(null);
    try {
      await f();
      avisar(t(aviso));
      setAbierto(false);
      setMotivo("");
      setNota("");
      onCambio();
    } catch (err) {
      setError(claveDeError(err));
    }
  }

  if (medida.conservar)
    return (
      <>
        {" "}
        <Etiqueta estado="pending">
          {t("keepKept")}: {t(CLAVE_MOTIVO[medida.conservar.motivo])}
        </Etiqueta>
        {medida.conservar.nota && <span className="muted"> · {medida.conservar.nota}</span>}{" "}
        <Boton
          type="button"
          pequeno
          onClick={() => accion(() => datos.usuarios.soltarMedida(medida.id), "keepReleasedToast")}
        >
          {t("keepRelease")}
        </Boton>
        {error && <Alerta tipo="err">{t(error)}</Alerta>}
      </>
    );

  if (!abierto)
    return (
      <>
        {" "}
        <Boton type="button" pequeno onClick={() => setAbierto(true)}>
          {t("keepButton")}
        </Boton>
      </>
    );

  const falta = motivo === "" || (motivo === "other" && nota.trim().length < 5);
  return (
    <div className="form" style={{ marginTop: 6 }}>
      <p className="hint">{t("keepHelp")}</p>
      <div className="field">
        <label htmlFor={`${id}-m`}>{t("keepReason")}</label>
        <select
          id={`${id}-m`}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value as MotivoConservacion | "")}
        >
          <option value="">{t("keepPick")}</option>
          {MOTIVOS_CONSERVACION.map((m) => (
            <option key={m} value={m}>
              {t(CLAVE_MOTIVO[m])}
            </option>
          ))}
        </select>
      </div>
      {motivo === "other" && (
        <div className="field">
          <label htmlFor={`${id}-n`}>{t("keepNote")}</label>
          <input
            id={`${id}-n`}
            type="text"
            maxLength={500}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
        </div>
      )}
      {error && <Alerta tipo="err">{t(error)}</Alerta>}
      <div className="actions" style={{ border: 0, padding: 0 }}>
        <Boton type="button" pequeno onClick={() => setAbierto(false)}>
          {t("cancel")}
        </Boton>
        <Boton
          type="button"
          pequeno
          variante="primary"
          disabled={falta}
          onClick={() =>
            accion(
              () => datos.usuarios.conservarMedida(medida.id, motivo as MotivoConservacion, nota),
              "keepKeptToast",
            )
          }
        >
          {t("keepConfirm")}
        </Boton>
      </div>
    </div>
  );
}

/** «5 h», «3 días»…: lo justo para valorar si el alta fue casi inmediata (sospechoso) o meses después. */
function tiempoLegible(horas: number): string {
  if (horas < 48) return `${horas} h`;
  const dias = Math.round(horas / 24);
  return dias < 60 ? `${dias} d` : `${Math.round(dias / 30)} mes.`;
}
