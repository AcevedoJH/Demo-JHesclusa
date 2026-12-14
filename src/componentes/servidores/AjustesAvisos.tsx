"use client";

/**
 * Preferencias → Avisos (2026-12-14): qué avisos salen en la campana, con cuánta antelación avisa la caducidad
 * del token de Instagram y si quiere correo cuando un servidor suyo se cae. Se guarda al cambiar. Lo CRÍTICO
 * (p. ej. un token que caduca en 3 días o menos) se ve siempre, aunque se silencie su tipo.
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Casilla } from "@/componentes/ui/Casilla";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import {
  DIAS_ANTELACION_TOKEN,
  TIPOS_AVISO,
  TIPOS_AVISO_TITULAR,
  type DiasAntelacionToken,
  type PreferenciasAvisos,
  type TipoAviso,
} from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { useEsTitular } from "./ConectarClaudeCode";

/** Texto de cada tipo de aviso en la lista de opciones. */
const NOMBRE: Record<TipoAviso, ClaveTexto> = {
  two_factor_missing: "avKindTwoFactor",
  instagram_token_expiring: "avKindTokenExpiring",
  instagram_token_no_date: "avKindTokenNoDate",
  server_offline: "avKindServerOffline",
  jobs_failed: "avKindJobsFailed",
  mcp_admin_token_old: "avKindMcpTokenOld",
  mcp_admin_token_no_date: "avKindMcpTokenNoDate",
  mcp_rotation_unfinished: "avKindMcpRotation",
  inactivity_unnotified: "avKindInactivity",
};

export function AjustesAvisos() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const esTitular = useEsTitular();
  // null = todavía cargando (los controles quedan desactivados hasta saber lo guardado).
  const [prefs, setPrefs] = useState<PreferenciasAvisos | null>(null);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setPrefs(a.avisos))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

  async function guardar(cambios: Partial<PreferenciasAvisos>) {
    const anterior = prefs;
    setPrefs((p) => (p ? { ...p, ...cambios } : p));
    try {
      const g = await datos.ajustes.guardar({ avisos: cambios });
      setPrefs(g.avisos);
      avisar(t("avSetSaved"));
    } catch (err) {
      setPrefs(anterior);
      avisar(t(claveDeError(err)));
    }
  }

  function alternarTipo(tipo: TipoAviso, ver: boolean) {
    if (!prefs) return;
    const resto = prefs.silenciados.filter((x) => x !== tipo);
    void guardar({ silenciados: ver ? resto : [...resto, tipo] });
  }

  const visibles = TIPOS_AVISO.filter((x) => esTitular || !TIPOS_AVISO_TITULAR.includes(x));

  return (
    <Tarjeta relleno>
      <h2>{t("avSetTitle")}</h2>
      <p className="muted small">{t("avSetDesc")}</p>

      <h3 className="small" style={{ margin: "12px 0 6px" }}>
        {t("avSetKinds")}
      </h3>
      <div className="form">
        {visibles.map((tipo) => (
          <Casilla
            key={tipo}
            checked={!(prefs?.silenciados ?? []).includes(tipo)}
            disabled={prefs === null}
            onChange={(e) => alternarTipo(tipo, e.target.checked)}
          >
            {t(NOMBRE[tipo])}
          </Casilla>
        ))}
      </div>

      <div className="field field-corto" style={{ marginTop: 16 }}>
        <label htmlFor="dias-antelacion-token">{t("avSetTokenDays")}</label>
        <select
          id="dias-antelacion-token"
          value={prefs?.diasAntelacionToken ?? ""}
          disabled={prefs === null}
          onChange={(e) =>
            void guardar({ diasAntelacionToken: Number(e.target.value) as DiasAntelacionToken })
          }
        >
          {DIAS_ANTELACION_TOKEN.map((n) => (
            <option key={n} value={n}>
              {t("avSetTokenDaysOpt", { n })}
            </option>
          ))}
        </select>
      </div>

      <h3 className="small" style={{ marginTop: 16 }}>
        {t("avSetEmailTitle")}
      </h3>
      <div className="form">
        <Casilla
          checked={prefs?.correoServidorCaido ?? true}
          disabled={prefs === null}
          onChange={(e) => void guardar({ correoServidorCaido: e.target.checked })}
        >
          {t("avSetEmailDown")}
        </Casilla>
      </div>
    </Tarjeta>
  );
}
