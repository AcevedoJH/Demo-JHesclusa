"use client";

/**
 * Preferencias → Fecha y hora (2026-12-14): zona horaria con la que se ven todas las fechas del panel y formato de
 * hora (según el idioma, 24 h o 12 h). Se guarda al cambiar; al guardar se aplica ya a toda la pantalla
 * (`fijarPreferenciasHora`). El servidor usa la misma zona para el resumen diario por correo.
 */
import { useEffect, useMemo, useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import { FORMATOS_HORA, type FormatoHora, type PreferenciasPantalla } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { fijarPreferenciasHora } from "@/lib/zonaHoraria";

const NOMBRE_FORMATO: Record<FormatoHora, ClaveTexto> = {
  auto: "dtFormatAuto",
  "24h": "dtFormat24",
  "12h": "dtFormat12",
};

/** Zonas que ofrece el navegador (más «UTC»); si no sabe listarlas, unas cuantas habituales. */
function listarZonas(actual: string): string[] {
  let zonas: string[] = [];
  try {
    zonas =
      (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.(
        "timeZone",
      ) ?? [];
  } catch {
    zonas = [];
  }
  if (zonas.length === 0)
    zonas = [
      "Europe/Madrid",
      "Europe/London",
      "Europe/Lisbon",
      "America/New_York",
      "America/Mexico_City",
      "America/Bogota",
      "America/Argentina/Buenos_Aires",
      "America/Santiago",
    ];
  return [...new Set(["UTC", ...zonas, actual])].sort();
}

export function AjustesHora() {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const [prefs, setPrefs] = useState<PreferenciasPantalla | null>(null);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setPrefs(a.pantalla))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

  const zonas = useMemo(
    () => listarZonas(prefs?.zonaHoraria ?? "Europe/Madrid"),
    [prefs?.zonaHoraria],
  );

  async function guardar(cambios: Partial<PreferenciasPantalla>) {
    const anterior = prefs;
    setPrefs((p) => (p ? { ...p, ...cambios } : p));
    try {
      const g = await datos.ajustes.guardar({ pantalla: cambios });
      setPrefs(g.pantalla);
      avisar(t("avSetSaved"));
      // Se aplica ya a toda la pantalla.
      fijarPreferenciasHora(g.pantalla.zonaHoraria, g.pantalla.formatoHora);
    } catch (err) {
      setPrefs(anterior);
      avisar(t(claveDeError(err)));
    }
  }

  function detectar() {
    const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zona) void guardar({ zonaHoraria: zona });
  }

  const ahora = (() => {
    if (!prefs) return "";
    try {
      return new Intl.DateTimeFormat(idioma === "es" ? "es-ES" : "en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        hourCycle:
          prefs.formatoHora === "12h" ? "h12" : prefs.formatoHora === "24h" ? "h23" : undefined,
        timeZone: prefs.zonaHoraria,
      }).format(new Date());
    } catch {
      return "";
    }
  })();

  return (
    <Tarjeta relleno>
      <h2>{t("dtTitle")}</h2>
      <p className="muted small">{t("dtDesc")}</p>
      <div className="form">
        <div className="campos-fila">
          <div className="field field-zona">
            <label htmlFor="zona-horaria">{t("dtZone")}</label>
            <select
              id="zona-horaria"
              value={prefs?.zonaHoraria ?? ""}
              disabled={prefs === null}
              onChange={(e) => void guardar({ zonaHoraria: e.target.value })}
            >
              {prefs === null && <option value="" />}
              {zonas.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
          <div className="field field-formato">
            <label htmlFor="formato-hora">{t("dtFormat")}</label>
            <select
              id="formato-hora"
              value={prefs?.formatoHora ?? ""}
              disabled={prefs === null}
              onChange={(e) => void guardar({ formatoHora: e.target.value as FormatoHora })}
            >
              {prefs === null && <option value="" />}
              {FORMATOS_HORA.map((f) => (
                <option key={f} value={f}>
                  {t(NOMBRE_FORMATO[f])}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <Boton variante="primary" type="button" disabled={prefs === null} onClick={detectar}>
            {t("dtDetect")}
          </Boton>
        </div>
        {ahora && <Alerta tipo="info">{t("dtNow", { hora: ahora })}</Alerta>}
        <p className="muted small">{t("dtHint")}</p>
      </div>
    </Tarjeta>
  );
}
