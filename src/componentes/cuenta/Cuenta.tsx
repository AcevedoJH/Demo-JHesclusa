"use client";

/**
 * Páginas de la cuenta (doc 20 §3), dentro de «Ajustes»:
 *  - «Mi cuenta» (`seccion="cuenta"`): perfil (correo y declaración de edad) y seguridad
 *    (contraseña, verificación en dos pasos, passkeys y sesiones).
 *  - «Privacidad y datos» (`seccion="privacidad"`): mis declaraciones de confianza y mis datos
 *    (descargarlos o darme de baja con 14 días de gracia).
 * Comparten la carga de la cuenta y las ventanas, por eso son un solo componente.
 *
 * Es de CUALQUIER persona con sesión (no es de administración).
 */
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { claveDeError } from "@/i18n/errores";
import { useEffect, useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { PerfilEditable } from "@/componentes/cuenta/PerfilEditable";
import { CuentasVinculadasTarjeta } from "@/componentes/cuenta/CuentasVinculadas";
import { ActividadMiCuenta } from "@/componentes/cuenta/ActividadMiCuenta";
import { AjustesSeguridad } from "@/componentes/cuenta/AjustesSeguridad";
import { Interruptor } from "@/componentes/ui/Interruptor";
import { Modal } from "@/componentes/ui/Modal";
import { ModalConfirmar } from "@/componentes/ui/ModalConfirmar";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import { useSesion } from "@/datos/sesion";
import type { DeclaracionFirmada, EstadoCuenta } from "@/datos/tipos";
import { usePreferencias } from "@/i18n/proveedor";
import { aCsv } from "@/lib/csv";
import { descargarCsv, descargarJson } from "@/lib/descargar";
import { diasHasta } from "@/lib/fechas";
import { exportarMisDatos } from "@/lib/exportacion";
import { formatearFechaHora } from "@/lib/zonaHoraria";
import {
  ModalBorrarCuenta,
  ModalClave,
  ModalCorreo,
  ModalQuitarRecuperacion,
  ModalRecuperacion,
  ModalDesactivar2FA,
  ModalDosFactores,
} from "./ModalesCuenta";

/** Qué ventana está abierta (ninguna a la vez que otra). */
type Ventana =
  | "correo"
  | "recuperacion"
  | "quitarRecuperacion"
  | "clave"
  | "dosFactores"
  | "dosFactoresApp"
  | "desactivar"
  | "borrar"
  | null;

export function Cuenta({ seccion }: { seccion: "cuenta" | "privacidad" }) {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const { sesion } = useSesion();
  const [cuenta, setCuenta] = useState<EstadoCuenta | null>(null);
  const [declaraciones, setDeclaraciones] = useState<DeclaracionFirmada[]>([]);
  const [error, setError] = useState<unknown>(false);
  const [intento, setIntento] = useState(0);
  /** Vista previa de «mis datos»: se cargan, se enseñan y solo se descargan si la persona lo decide. */
  const [vistaDatos, setVistaDatos] = useState<unknown>(null);
  const [ventana, setVentana] = useState<Ventana>(null);
  // Segunda confirmación antes de cerrar sesiones (un dedo mal puesto no debe echar a nadie de un dispositivo).
  // Passkey que se va a quitar (se pide confirmación: no se puede deshacer).
  const [quitandoPasskey, setQuitandoPasskey] = useState<{ id: string; nombre: string } | null>(
    null,
  );
  const [cerrando, setCerrando] = useState<
    { tipo: "una"; id: string; dispositivo: string } | { tipo: "otras" } | null
  >(null);

  useEffect(() => {
    let activo = true;
    Promise.all([datos.cuenta.obtener(), datos.servidores.declaraciones()])
      .then(([c, d]) => {
        if (!activo) return;
        setCuenta(c);
        setDeclaraciones(d);
      })
      .catch((err) => {
        if (activo) setError(err);
      });
    return () => {
      activo = false;
    };
  }, [datos, intento]);

  if (error)
    return (
      <ErrorCarga
        mensaje="errLoad"
        error={error}
        onReintentar={() => {
          setError(false);
          setIntento((n) => n + 1);
        }}
      />
    );
  if (cuenta === null || sesion.estado !== "autenticado") {
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  }

  // Quien administra (titular o delegado) tiene el 2FA obligatorio: no puede desactivarlo.
  const dosFactoresObligatorio = sesion.usuario.rol !== "user";

  /** Cierra la ventana y guarda el estado nuevo de la cuenta. */
  const cambio = (estado: EstadoCuenta) => setCuenta(estado);
  const cerrar = () => setVentana(null);

  async function accion(hacer: () => Promise<EstadoCuenta>, aviso: Parameters<typeof t>[0]) {
    try {
      setCuenta(await hacer());
      avisar(t(aviso));
    } catch (err) {
      avisar(t(claveDeError(err)));
    }
  }

  async function reenviarVerificacion() {
    try {
      const { entregado } = await datos.cuenta.reenviarVerificacion();
      avisar(t(entregado ? "accVerifySent" : "accVerifyNotSent"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    }
  }

  /** Carga los datos y abre la vista previa (no descarga nada todavía). */
  async function verMisDatos() {
    try {
      setVistaDatos(
        datos.cuenta.exportarMisDatos
          ? await datos.cuenta.exportarMisDatos()
          : await exportarMisDatos(datos),
      );
    } catch (err) {
      avisar(t(claveDeError(err)));
    }
  }

  /** Descarga lo que se está viendo en la vista previa. */
  function descargarMisDatos() {
    descargarJson("mis-datos-jhesclusa.json", vistaDatos);
    setVistaDatos(null);
    avisar(t("accExported"));
  }

  /** Descarga lo mismo en CSV (`campo,valor`), para abrirlo en una hoja de cálculo. */
  function descargarMisDatosCsv() {
    descargarCsv("mis-datos-jhesclusa.csv", aCsv(vistaDatos));
    setVistaDatos(null);
    avisar(t("accExported"));
  }

  /** Descarga el registro sellado completo (texto aceptado, IP, sellos y estado de la cadena). */
  async function exportarRegistro() {
    try {
      descargarJson(
        "mis-declaraciones-jhesclusa.json",
        await datos.servidores.exportarDeclaraciones(),
      );
      avisar(t("accExported"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    }
  }

  return (
    <section>
      {cuenta.bajaProgramadaPara && (
        <Alerta tipo="warn" style={{ marginBottom: 16 }}>
          {t(cuenta.bajaPorInactividad ? "accDeletionInactivityBanner" : "accDeletionBanner", {
            fecha: cuenta.bajaProgramadaPara,
            dias: diasHasta(cuenta.bajaProgramadaPara, new Date()),
          })}{" "}
          <Boton
            pequeno
            onClick={() => accion(() => datos.cuenta.cancelarBaja(), "accDeletionCancelled")}
          >
            {t("accCancelDeletion")}
          </Boton>
        </Alerta>
      )}

      {seccion === "cuenta" && (
        <>
          <Tarjeta relleno style={{ marginBottom: 16 }}>
            <PerfilEditable cuenta={cuenta} alGuardar={setCuenta} />
            <p className="small" style={{ margin: "6px 0" }}>
              <b>{t("email")}</b>: {cuenta.correo}{" "}
              <Boton pequeno variante="primary" onClick={() => setVentana("correo")}>
                {t("accChangeEmail")}
              </Boton>
            </p>
            {!cuenta.correoVerificado && (
              <Alerta tipo="warn">
                {t("accEmailUnverified")}{" "}
                <Boton pequeno onClick={() => void reenviarVerificacion()}>
                  {t("accResendVerify")}
                </Boton>
              </Alerta>
            )}
            {cuenta.correoPendiente && (
              <Alerta tipo="info">
                {t("accEmailPending", { correo: cuenta.correoPendiente })}
              </Alerta>
            )}
            {/* Correo de recuperación (opcional): solo un aviso suave aquí, sin franjas ni avisos en el buzón. */}
            {cuenta.correoRecuperacion === null ? (
              <Alerta tipo="warn" data-testid="rec-sin-configurar">
                {t("recNone")}{" "}
                <Boton pequeno variante="primary" onClick={() => setVentana("recuperacion")}>
                  {t("recSetUp")}
                </Boton>
              </Alerta>
            ) : (
              <p className="small" style={{ margin: "6px 0" }} data-testid="rec-configurado">
                {cuenta.correoRecuperacionVerificado
                  ? t("recCurrent", { correo: cuenta.correoRecuperacion })
                  : t("recPending", { correo: cuenta.correoRecuperacion })}{" "}
                <Boton pequeno variante="primary" onClick={() => setVentana("recuperacion")}>
                  {t("recChange")}
                </Boton>{" "}
                <Boton pequeno variante="danger" onClick={() => setVentana("quitarRecuperacion")}>
                  {t("recRemove")}
                </Boton>
              </p>
            )}
            {/* El titular no hace declaración de edad: sin fecha, no se muestra la frase. */}
            {cuenta.edadDeclaradaEl !== "" && (
              <p className="small muted" style={{ margin: "6px 0" }}>
                {t("accAgeDecl", { fecha: cuenta.edadDeclaradaEl })}
              </p>
            )}
          </Tarjeta>

          <Tarjeta relleno style={{ marginBottom: 16 }}>
            <h2>{t("accSecurity")}</h2>
            <div className="cuenta-bloque small">
              <span className="cuenta-etiqueta">{t("password")}</span>
              <Boton pequeno variante="primary" onClick={() => setVentana("clave")}>
                {t("chgPw")}
              </Boton>
            </div>
            <div className="cuenta-bloque small">
              <span className="cuenta-etiqueta">{t("acc2fa")}</span>
              {/* Apagado: pulsarlo abre la ventana para elegir el método. Encendido: pulsarlo pide la contraseña para apagarlo. */}
              <div className="cuenta-fila">
                <Interruptor
                  activado={cuenta.dosFactores}
                  aria-label={t("acc2fa")}
                  disabled={cuenta.dosFactores && dosFactoresObligatorio}
                  onCambio={() => setVentana(cuenta.dosFactores ? "desactivar" : "dosFactores")}
                />
                <Etiqueta estado={cuenta.dosFactores ? "online" : "rejected"}>
                  {t(
                    cuenta.dosFactores
                      ? cuenta.metodoDosFactores === "email"
                        ? "acc2faOnMail"
                        : "acc2faOn"
                      : "accOff",
                  )}
                </Etiqueta>
                {cuenta.dosFactores && cuenta.metodoDosFactores === "email" && (
                  <Boton pequeno variante="primary" onClick={() => setVentana("dosFactoresApp")}>
                    {t("acc2faUseApp")}
                  </Boton>
                )}
              </div>
              <p className="small muted" style={{ margin: "6px 0 0" }}>
                {cuenta.dosFactores && dosFactoresObligatorio
                  ? t("acc2faRequired")
                  : t("acc2faHint")}
              </p>
            </div>
            <div className="cuenta-bloque small">
              <span className="cuenta-etiqueta">
                {t("accPasskeys")}:{" "}
                {cuenta.passkeys.length > 0 ? cuenta.passkeys.length : t("accPasskeyNone")}
              </span>
              {cuenta.passkeys.length > 0 && (
                <ul className="cuenta-sesiones">
                  {cuenta.passkeys.map((p) => (
                    <li key={p.id}>
                      {p.nombre}{" "}
                      <Boton
                        pequeno
                        variante="danger"
                        aria-label={t("accPasskeyRemoveOf", { nombre: p.nombre })}
                        onClick={() => setQuitandoPasskey({ id: p.id, nombre: p.nombre })}
                      >
                        {t("recRemove")}
                      </Boton>
                    </li>
                  ))}
                </ul>
              )}
              <Boton
                pequeno
                onClick={() =>
                  accion(
                    () => datos.cuenta.anadirPasskey(`Passkey ${cuenta.passkeys.length + 1}`),
                    "accPasskeyAdded",
                  )
                }
              >
                {t("addPasskey")}
              </Boton>
            </div>
            <div className="cuenta-bloque small">
              <span className="cuenta-etiqueta">
                {t("accSessions")}: {cuenta.sesiones.length}
              </span>
              {/* Caducidad por inactividad: se elige aquí, justo antes de la lista de sesiones a las que afecta. */}
              <AjustesSeguridad />
              <ul className="cuenta-sesiones">
                {cuenta.sesiones.map((s) => (
                  <li key={s.id}>
                    {s.dispositivo}
                    {s.actual ? ` · ${t("accSessionCurrent")}` : ""} ·{" "}
                    <span className="muted">{formatearFechaHora(s.ultimaActividad, idioma)}</span>
                    {!s.actual && (
                      <>
                        {" "}
                        <Boton
                          pequeno
                          variante="danger"
                          aria-label={t("accSessionCloseOf", { dispositivo: s.dispositivo })}
                          onClick={() =>
                            setCerrando({ tipo: "una", id: s.id, dispositivo: s.dispositivo })
                          }
                        >
                          {t("accSessionClose")}
                        </Boton>
                      </>
                    )}
                  </li>
                ))}
              </ul>
              <Boton
                pequeno
                variante="danger"
                disabled={cuenta.sesiones.length <= 1}
                onClick={() => setCerrando({ tipo: "otras" })}
              >
                {t("closeSessions")}
              </Boton>
            </div>
            <ActividadMiCuenta />
          </Tarjeta>
          <CuentasVinculadasTarjeta />
        </>
      )}

      {/* Vista previa de los datos: se lee primero y se descarga desde aquí si se quiere. */}
      <Modal
        abierto={vistaDatos !== null}
        titulo={t("accPreviewTitle")}
        onCerrar={() => setVistaDatos(null)}
      >
        <p className="muted small">{t("accPreviewText")}</p>
        <pre
          className="mono small"
          tabIndex={0}
          aria-label={t("accPreviewTitle")}
          data-testid="vista-datos"
          style={{ maxHeight: "50vh", overflow: "auto", whiteSpace: "pre-wrap" }}
        >
          {JSON.stringify(vistaDatos, null, 2)}
        </pre>
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton onClick={() => setVistaDatos(null)}>{t("close")}</Boton>
          <Boton alFinal onClick={descargarMisDatosCsv}>
            {t("accDownloadCsv")}
          </Boton>
          <Boton variante="primary" onClick={descargarMisDatos}>
            {t("accDownloadJson")}
          </Boton>
        </div>
      </Modal>

      <ModalConfirmar
        abierto={quitandoPasskey !== null}
        titulo={t("confPasskeyRemoveTitle")}
        textoAccion={t("recRemove")}
        conCasilla={false}
        onCerrar={() => setQuitandoPasskey(null)}
        onConfirmar={() => {
          const p = quitandoPasskey;
          setQuitandoPasskey(null);
          if (p) void accion(() => datos.cuenta.quitarPasskey(p.id), "accPasskeyRemoved");
        }}
      >
        <p className="small">
          {t("confPasskeyRemoveText", { nombre: quitandoPasskey?.nombre ?? "" })}
        </p>
      </ModalConfirmar>

      {/* Segunda confirmación al cerrar sesiones: acción de seguridad, sin «No volver a mostrar». */}
      <ModalConfirmar
        abierto={cerrando !== null}
        titulo={t(cerrando?.tipo === "otras" ? "confCloseOthersTitle" : "confCloseSessionTitle")}
        textoAccion={t(cerrando?.tipo === "otras" ? "closeSessions" : "accSessionClose")}
        conCasilla={false}
        onCerrar={() => setCerrando(null)}
        onConfirmar={() => {
          const c = cerrando;
          setCerrando(null);
          if (c?.tipo === "otras")
            void accion(() => datos.cuenta.cerrarOtrasSesiones(), "accSessionsClosed");
          else if (c) void accion(() => datos.cuenta.cerrarSesion(c.id), "accSessionClosedOne");
        }}
      >
        <p className="small">
          {cerrando?.tipo === "una"
            ? t("confCloseSessionText", { dispositivo: cerrando.dispositivo })
            : t("confCloseOthersText")}
        </p>
      </ModalConfirmar>

      {seccion === "privacidad" && (
        <>
          <Tarjeta relleno style={{ marginBottom: 16 }}>
            <h2>{t("accDecl")}</h2>
            <p className="muted small">{t("accDeclDesc")}</p>
            {declaraciones.length === 0 ? (
              <p className="muted small">{t("accDeclNone")}</p>
            ) : (
              <div className="table-wrap" tabIndex={0} role="region" aria-label={t("accDecl")}>
                <table>
                  <thead>
                    <tr>
                      <th>{t("accHost")}</th>
                      <th>{t("accDeclReason")}</th>
                      <th>{t("colDate")}</th>
                      <th>{t("colStatus")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {declaraciones.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <span className="mono">{d.host}</span>
                          <div className="muted small">{d.servidorNombre}</div>
                        </td>
                        <td>
                          {d.motivo === "alta" ? t("accDeclReasonAlta") : t("accDeclReasonRecon")}
                        </td>
                        <td className="muted">{formatearFechaHora(d.aceptadaEn, idioma)}</td>
                        <td>
                          {d.revocadaEn ? (
                            <Etiqueta
                              estado="offline"
                              title={t("accDeclRevokedOn", {
                                fecha: formatearFechaHora(d.revocadaEn, idioma),
                              })}
                            >
                              {t("accDeclRevoked")}
                            </Etiqueta>
                          ) : (
                            <Etiqueta estado="online">{t("accActive")}</Etiqueta>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="muted small">{t("accDeclKept")}</p>
            {declaraciones.length > 0 && (
              <div className="actions" style={{ border: 0, margin: 0 }}>
                <Boton onClick={exportarRegistro}>{t("accDeclExportAll")}</Boton>
              </div>
            )}
          </Tarjeta>

          <Tarjeta relleno style={{ marginBottom: 16 }}>
            <h2>{t("accData")}</h2>
            <p className="muted small">{t("accDataDesc")}</p>
            <div className="actions" style={{ border: 0, margin: 0 }}>
              <Boton onClick={() => void verMisDatos()}>{t("accExportData")}</Boton>
              <Boton
                variante="danger"
                disabled={cuenta.bajaProgramadaPara !== null}
                onClick={() => setVentana("borrar")}
              >
                {t("accDelete")}
              </Boton>
            </div>
          </Tarjeta>
        </>
      )}

      <ModalCorreo abierto={ventana === "correo"} onCerrar={cerrar} onCambio={cambio} />
      <ModalRecuperacion
        abierto={ventana === "recuperacion"}
        actual={cuenta.correoRecuperacion}
        onCerrar={cerrar}
        onCambio={cambio}
      />
      <ModalQuitarRecuperacion
        abierto={ventana === "quitarRecuperacion"}
        onCerrar={cerrar}
        onCambio={cambio}
      />
      <ModalClave abierto={ventana === "clave"} onCerrar={cerrar} onCambio={cambio} />
      <ModalDosFactores abierto={ventana === "dosFactores"} onCerrar={cerrar} onCambio={cambio} />
      <ModalDosFactores
        abierto={ventana === "dosFactoresApp"}
        onCerrar={cerrar}
        onCambio={cambio}
        soloApp
      />
      <ModalDesactivar2FA abierto={ventana === "desactivar"} onCerrar={cerrar} onCambio={cambio} />
      <ModalBorrarCuenta abierto={ventana === "borrar"} onCerrar={cerrar} onCambio={cambio} />
    </section>
  );
}
