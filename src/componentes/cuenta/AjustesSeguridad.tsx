"use client";

/**
 * My account → Security: (1) email on signing in from a new device (it can be turned off; the sign-in is recorded
 * anyway in "My account activity") and (2) close the session after a time without activity (15 min to 24 h, or never). The server
 * enforces it (`POST /me/activity` renews the clock) and the browser warns a minute before (`CierrePorInactividad`).
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Interruptor } from "@/componentes/ui/Interruptor";
import { useDatos } from "@/datos/fuente";
import { MINUTOS_INACTIVIDAD, type ModoSesionesClave } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { fijarInactividad } from "@/lib/inactividad";

const NOMBRE: Record<number, ClaveTexto> = {
  15: "secIdleOpt15",
  30: "secIdleOpt30",
  60: "secIdleOpt60",
  480: "secIdleOpt480",
  720: "secIdleOpt720",
  1440: "secIdleOpt1440",
};

export function AjustesSeguridad() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // `undefined` = still loading; `null` = never.
  const [minutos, setMinutos] = useState<number | null | undefined>(undefined);
  // `undefined` = still loading.
  const [avisoNuevo, setAvisoNuevo] = useState<boolean | undefined>(undefined);
  const [sesiones, setSesiones] = useState<ModoSesionesClave | undefined>(undefined);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => {
        if (!activo) return;
        setMinutos(a.seguridad.cierreInactividadMin);
        setAvisoNuevo(a.seguridad.avisoDispositivoNuevo);
        setSesiones(a.seguridad.sesionesAlCambiarClave);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

  async function cambiar(valor: string) {
    const nuevo = valor === "never" ? null : Number(valor);
    const anterior = minutos;
    setMinutos(nuevo);
    try {
      const g = await datos.ajustes.guardar({ seguridad: { cierreInactividadMin: nuevo } });
      setMinutos(g.seguridad.cierreInactividadMin);
      fijarInactividad(g.seguridad.cierreInactividadMin);
      avisar(t("avSetSaved"));
    } catch (err) {
      setMinutos(anterior);
      avisar(t(claveDeError(err)));
    }
  }

  async function cambiarSesiones(valor: ModoSesionesClave) {
    const anterior = sesiones;
    setSesiones(valor);
    try {
      const g = await datos.ajustes.guardar({ seguridad: { sesionesAlCambiarClave: valor } });
      setSesiones(g.seguridad.sesionesAlCambiarClave);
      avisar(t("avSetSaved"));
    } catch (err) {
      setSesiones(anterior);
      avisar(t(claveDeError(err)));
    }
  }

  async function cambiarAvisoNuevo() {
    if (avisoNuevo === undefined) return;
    const anterior = avisoNuevo;
    setAvisoNuevo(!anterior);
    try {
      const g = await datos.ajustes.guardar({ seguridad: { avisoDispositivoNuevo: !anterior } });
      setAvisoNuevo(g.seguridad.avisoDispositivoNuevo);
      avisar(t("avSetSaved"));
    } catch (err) {
      setAvisoNuevo(anterior);
      avisar(t(claveDeError(err)));
    }
  }

  return (
    <>
      <div className="field">
        <div className="cuenta-fila">
          <Interruptor
            activado={avisoNuevo === true}
            aria-label={t("secNewDeviceLbl")}
            disabled={avisoNuevo === undefined}
            onCambio={() => void cambiarAvisoNuevo()}
          />
          <span>{t("secNewDeviceLbl")}</span>
        </div>
        <p className="muted small">{t("secNewDeviceHint")}</p>
      </div>
      <div className="field field-zona">
        <label htmlFor="sesiones-al-cambiar-clave">{t("pwSessSetLbl")}</label>
        <select
          id="sesiones-al-cambiar-clave"
          value={sesiones ?? ""}
          disabled={sesiones === undefined}
          onChange={(e) => void cambiarSesiones(e.target.value as ModoSesionesClave)}
        >
          {sesiones === undefined && <option value="" />}
          <option value="all">{t("pwSessAll")}</option>
          <option value="others">{t("pwSessOthers")}</option>
          <option value="none">{t("pwSessNone")}</option>
        </select>
        <p className="muted small">{t("pwSessSetHint")}</p>
      </div>
      <div className="field field-corto">
        <label htmlFor="cierre-inactividad">{t("secIdleLbl")}</label>
        <select
          id="cierre-inactividad"
          value={minutos === undefined ? "" : (minutos ?? "never")}
          disabled={minutos === undefined}
          onChange={(e) => void cambiar(e.target.value)}
        >
          {minutos === undefined && <option value="" />}
          <option value="never">{t("secIdleNever")}</option>
          {MINUTOS_INACTIVIDAD.map((m) => (
            <option key={m} value={m}>
              {t(NOMBRE[m]!)}
            </option>
          ))}
        </select>
        <p className="muted small">{t("secIdleHint")}</p>
      </div>
    </>
  );
}
