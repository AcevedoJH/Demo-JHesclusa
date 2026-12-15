"use client";

/**
 * Mi cuenta → Seguridad: cerrar la sesión tras un tiempo sin actividad (de 15 min a 24 h, o nunca). Lo hace cumplir
 * el servidor (`POST /me/activity` renueva el reloj) y el navegador avisa un minuto antes (`CierrePorInactividad`).
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { useDatos } from "@/datos/fuente";
import { MINUTOS_INACTIVIDAD } from "@/datos/tipos";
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
  // `undefined` = todavía cargando; `null` = nunca.
  const [minutos, setMinutos] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setMinutos(a.seguridad.cierreInactividadMin))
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

  return (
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
  );
}
