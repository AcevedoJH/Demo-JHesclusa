"use client";

/**
 * My account → Security → "My account activity". The person sees the latest
 * important events of THEIR account to detect something they did not do: sign-ins, new devices,
 * email or two-step verification changes, closed sessions, tokens and servers. It is a summary: no IP
 * or failed attempts (only the owner sees those). It loads when the button is pressed.
 */
import { useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { useDatos } from "@/datos/fuente";
import type { ActividadCuentaEntrada } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { formatearFechaHora } from "@/lib/zonaHoraria";

/** Text of each action the person can see (the server's closed list). */
const TEXTO_ACCION: Record<string, ClaveTexto> = {
  "acceso.login": "actLogin",
  "acceso.login_2fa": "actLogin2fa",
  "acceso.login_social": "actLoginSocial",
  "acceso.dispositivo_nuevo": "actNewDevice",
  "dos_factores.activar": "act2faOn",
  "dos_factores.activar_correo": "act2faMailOn",
  "dos_factores.desactivar": "act2faOff",
  "cuenta.cambiar_correo_pedir": "actMailAsk",
  "cuenta.cambiar_correo": "actMailChanged",
  "cuenta.revertir_correo": "actMailReverted",
  "cuenta.correo_recuperacion_poner": "actRecAdd",
  "cuenta.correo_recuperacion_confirmar": "actRecConfirm",
  "cuenta.correo_recuperacion_quitar": "actRecRemove",
  "cuenta.verificar_correo": "actMailVerified",
  "cuenta.vincular_proveedor": "actLinkProvider",
  "cuenta.desvincular_proveedor": "actUnlinkProvider",
  "cuenta.exportar": "actExport",
  "cuenta.baja_solicitar": "actDeleteAsk",
  "cuenta.baja_cancelar": "actDeleteCancel",
  "sesiones.cerrar_una": "actSessionOne",
  "sesiones.cerrar_otras": "actSessionOthers",
  "token_gateway.crear": "actTokenNew",
  "token_gateway.revocar": "actTokenRevoke",
  "token_gateway.borrar": "actTokenDelete",
  "servidor.registrar": "actSrvAdd",
  "servidor.registrar_externo": "actSrvAddExt",
  "servidor.eliminar": "actSrvDelete",
  "servidor.conectar": "actSrvConnect",
  "servidor.desconectar": "actSrvDisconnect",
};

export function ActividadMiCuenta() {
  const { t, idioma } = usePreferencias();
  const datos = useDatos();
  const [filas, setFilas] = useState<ActividadCuentaEntrada[] | null>(null);
  const [abierta, setAbierta] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<ClaveTexto | null>(null);

  async function alternar() {
    if (abierta) {
      setAbierta(false);
      return;
    }
    setAbierta(true);
    setCargando(true);
    setError(null);
    try {
      setFilas(await datos.cuenta.actividad());
    } catch (e) {
      setError(claveDeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="cuenta-bloque small" data-testid="actividad-mi-cuenta">
      <span className="cuenta-etiqueta">{t("actTitle")}</span>
      <p className="muted small">{t("actIntro")}</p>
      <div>
        <Boton pequeno aria-expanded={abierta} onClick={() => void alternar()}>
          {abierta ? t("actHide") : t("actShow")}
        </Boton>
      </div>
      {abierta && (
        <>
          {error && <Alerta tipo="err">{t(error)}</Alerta>}
          {cargando && <p className="muted small">{t("cargando")}</p>}
          {!cargando && !error && filas !== null && filas.length === 0 && (
            <p className="muted small">{t("actEmpty")}</p>
          )}
          {filas !== null && filas.length > 0 && (
            <ul className="cuenta-sesiones" aria-label={t("actTitle")}>
              {filas.map((f) => (
                <li key={f.id}>
                  {TEXTO_ACCION[f.accion] ? t(TEXTO_ACCION[f.accion]!) : f.accion} ·{" "}
                  <span className="muted">{formatearFechaHora(f.en, idioma)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="muted small">{t("actNote")}</p>
        </>
      )}
    </div>
  );
}
