"use client";

/**
 * Preferencias → Avisos (2026-12-14): qué avisos salen en la campana, con cuánta antelación avisa la caducidad
 * del token de Instagram y si quiere correo cuando un servidor suyo se cae. Se guarda al cambiar. Lo CRÍTICO
 * (p. ej. un token que caduca en 3 días o menos) se ve siempre, aunque se silencie su tipo.
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Casilla } from "@/componentes/ui/Casilla";
import { Interruptor } from "@/componentes/ui/Interruptor";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import {
  TIPOS_AVISO,
  TIPOS_AVISO_TITULAR,
  type PreferenciasAvisos,
  type TipoAviso,
} from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { useEsTitular } from "./ConectarClaudeCode";
import { SelectorServidoresCaida, type ServidorElegible } from "./SelectorServidoresCaida";

/** Texto de cada tipo de aviso en la lista de opciones. */
const NOMBRE: Partial<Record<TipoAviso, ClaveTexto>> = {
  two_factor_missing: "avKindTwoFactor",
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

  // ¿Hay algo de lo que avisar? Sin servidor con Instagram / sin tokens de gateway, la alerta no se puede activar.
  const [hayInstagram, setHayInstagram] = useState(false);
  const [hayTokens, setHayTokens] = useState(false);
  // Servidores entre los que elegir para el correo de «servidor caído».
  const [elegibles, setElegibles] = useState<ServidorElegible[]>([]);
  useEffect(() => {
    let activo = true;
    datos.servidores
      .listar()
      .then((l) => {
        if (!activo) return;
        setHayInstagram(l.some((s) => s.tokenEmitidoEn !== undefined));
        setElegibles(l.filter((s) => s.conectado).map((s) => ({ id: s.id, nombre: s.nombre })));
      })
      .catch(() => undefined);
    datos.tokens
      .listar()
      .then((l) => activo && setHayTokens(l.some((x) => x.estado !== "revoked")))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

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
            {t(NOMBRE[tipo] ?? "avKindTwoFactor")}
          </Casilla>
        ))}
      </div>

      <h3 className="small" style={{ marginTop: 16 }}>
        {t("avSetTokensTitle")}
      </h3>
      <div className="form">
        <Casilla
          checked={prefs?.alertasToken.instagram ?? false}
          disabled={prefs === null || !hayInstagram}
          onChange={(e) =>
            prefs &&
            void guardar({ alertasToken: { ...prefs.alertasToken, instagram: e.target.checked } })
          }
        >
          {t("avSetTokenIg")}
        </Casilla>
        {!hayInstagram && <p className="muted small">{t("avSetTokenIgNone")}</p>}
        <Casilla
          checked={prefs?.alertasToken.gateway ?? false}
          disabled={prefs === null || !hayTokens}
          onChange={(e) =>
            prefs &&
            void guardar({ alertasToken: { ...prefs.alertasToken, gateway: e.target.checked } })
          }
        >
          {t("avSetTokenGw")}
        </Casilla>
        {!hayTokens && <p className="muted small">{t("avSetTokenGwNone")}</p>}
        <p className="muted small">{t("avSetTokenHint")}</p>
      </div>

      <h3 className="small" style={{ marginTop: 16 }}>
        {t("avSetEmailTitle")}
      </h3>
      <div className="field">
        <div className="cuenta-fila">
          <Interruptor
            activado={prefs?.correoFalloPublicacion === "instant"}
            aria-label={t("avSetFailedLbl")}
            disabled={prefs === null}
            onCambio={() =>
              void guardar({
                correoFalloPublicacion:
                  prefs?.correoFalloPublicacion === "instant" ? "off" : "instant",
              })
            }
          />
          <span>{t("avSetFailedLbl")}</span>
        </div>
        <p className="muted small">{t("avSetFailedHint")}</p>
      </div>
      {/* Ancla de «Activar el aviso por correo» (la campana de avisos enlaza aquí). */}
      <div className="form" id="aviso-correo-caida" style={{ scrollMarginTop: 80 }}>
        <div className="cuenta-fila">
          <Interruptor
            activado={prefs?.correoServidorCaido ?? true}
            aria-label={t("avSetEmailDown")}
            disabled={prefs === null}
            onCambio={() =>
              void guardar({ correoServidorCaido: !(prefs?.correoServidorCaido ?? true) })
            }
          />
          <span>{t("avSetEmailDown")}</span>
        </div>
        {prefs?.correoServidorCaido !== false && (
          <SelectorServidoresCaida
            servidores={elegibles}
            seleccion={prefs?.correoServidorCaidoServidores ?? null}
            disabled={prefs === null}
            onCambio={(sel) => void guardar({ correoServidorCaidoServidores: sel })}
          />
        )}
      </div>
    </Tarjeta>
  );
}
