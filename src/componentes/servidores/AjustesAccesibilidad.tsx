"use client";

/**
 * Preferencias → Accesibilidad (punto 7, 2026-12-15): menos animaciones, contraste alto, tamaño del texto y densidad.
 * Se guarda en la cuenta al cambiar y se aplica al momento a toda la pantalla (`fijarAccesibilidad`: atributos
 * `data-*` en <html> que lee `tokens.css`). El resto del panel lo recupera al entrar (`SincronizarAspecto`).
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Casilla } from "@/componentes/ui/Casilla";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import {
  DENSIDADES,
  TAMANOS_TEXTO,
  type Densidad,
  type PreferenciasAccesibilidad,
  type TamanoTexto,
} from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { fijarAccesibilidad } from "@/lib/accesibilidad";

const NOMBRE_TEXTO: Record<TamanoTexto, ClaveTexto> = {
  normal: "a11yTextNormal",
  large: "a11yTextLarge",
  xlarge: "a11yTextXLarge",
};
const NOMBRE_DENSIDAD: Record<Densidad, ClaveTexto> = {
  comfortable: "a11yDensityComfortable",
  compact: "a11yDensityCompact",
};

export function AjustesAccesibilidad() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // null = todavía cargando (los campos quedan desactivados hasta saber lo guardado).
  const [prefs, setPrefs] = useState<PreferenciasAccesibilidad | null>(null);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setPrefs(a.accesibilidad))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

  async function guardar(cambios: Partial<PreferenciasAccesibilidad>) {
    const anterior = prefs;
    if (anterior) fijarAccesibilidad({ ...anterior, ...cambios }); // se ve ya, sin esperar al servidor
    setPrefs((p) => (p ? { ...p, ...cambios } : p));
    try {
      const g = await datos.ajustes.guardar({ accesibilidad: cambios });
      setPrefs(g.accesibilidad);
      fijarAccesibilidad(g.accesibilidad);
      avisar(t("avSetSaved"));
    } catch (err) {
      setPrefs(anterior);
      if (anterior) fijarAccesibilidad(anterior);
      avisar(t(claveDeError(err)));
    }
  }

  return (
    <Tarjeta relleno>
      <h2>{t("a11yTitle")}</h2>
      <p className="muted small">{t("a11yDesc")}</p>
      <div className="form">
        <Casilla
          checked={prefs?.reducirMovimiento ?? false}
          disabled={prefs === null}
          onChange={(e) => void guardar({ reducirMovimiento: e.target.checked })}
        >
          {t("a11yMotion")}
        </Casilla>
        <Casilla
          checked={prefs?.contrasteAlto ?? false}
          disabled={prefs === null}
          onChange={(e) => void guardar({ contrasteAlto: e.target.checked })}
        >
          {t("a11yContrast")}
        </Casilla>
        <div className="campos-fila">
          <div className="field">
            <label htmlFor="a11y-texto">{t("a11yTextSize")}</label>
            <select
              id="a11y-texto"
              value={prefs?.tamanoTexto ?? ""}
              disabled={prefs === null}
              onChange={(e) => void guardar({ tamanoTexto: e.target.value as TamanoTexto })}
            >
              {prefs === null && <option value="" />}
              {TAMANOS_TEXTO.map((x) => (
                <option key={x} value={x}>
                  {t(NOMBRE_TEXTO[x])}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="a11y-densidad">{t("a11yDensity")}</label>
            <select
              id="a11y-densidad"
              value={prefs?.densidad ?? ""}
              disabled={prefs === null}
              onChange={(e) => void guardar({ densidad: e.target.value as Densidad })}
            >
              {prefs === null && <option value="" />}
              {DENSIDADES.map((x) => (
                <option key={x} value={x}>
                  {t(NOMBRE_DENSIDAD[x])}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="muted small">{t("a11yHint")}</p>
      </div>
    </Tarjeta>
  );
}
