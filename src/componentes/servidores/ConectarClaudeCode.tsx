"use client";

/**
 * «Conectar Claude Code»: los pasos y el comando listo para copiar (la persona elige su sistema operativo y si
 * quiere el comando sencillo o el de secretos ocultos; la generación está en `lib/comandoClaudeCode.ts`). Claude Code usa SU PROPIA
 * suscripción de Claude; el panel solo le da un token de gateway (ADR-011): nunca pide claves de
 * Anthropic.
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import { useSesion } from "@/datos/sesion";
import type { ServidorMcp } from "@/datos/tipos";
import { GATEWAY_DETRAS_DE_ACCESS } from "@/configuracion/sitio";
import { useTexto } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";
import { comandoConectar, esModo, esSistema, terminalDe } from "@/lib/comandoClaudeCode";
import { useConfigComando } from "./useConfigComando";

/** ¿Es la persona con sesión el titular? Solo él necesita las cabeceras de Cloudflare Access. */
export function useEsTitular(): boolean {
  const { sesion } = useSesion();
  return sesion.estado === "autenticado" && sesion.usuario.rol === "owner";
}

export function ConectarClaudeCode() {
  const t = useTexto();
  const avisar = useAviso();
  const datos = useDatos();
  const esTitular = useEsTitular();
  const [servidores, setServidores] = useState<ServidorMcp[] | null>(null);
  const [elegido, setElegido] = useState("");
  const { sistema, modo, setSistema, setModo } = useConfigComando();
  const conAccess = esTitular && GATEWAY_DETRAS_DE_ACCESS;

  useEffect(() => {
    let activo = true;
    datos.servidores
      .listar()
      .then((l) => {
        if (!activo) return;
        setServidores(l);
        setElegido((antes) => antes || l[0]?.id || "");
      })
      .catch(() => {
        if (activo) setServidores([]);
      });
    return () => {
      activo = false;
    };
  }, [datos]);

  const servidor = servidores?.find((x) => x.id === elegido);
  const comando = servidor
    ? comandoConectar(servidor.slug, { sistema, modo, titular: esTitular })
    : "";

  async function copiar() {
    avisar(t((await copiarAlPortapapeles(comando)) ? "ccCopied" : "errGeneric"));
  }

  return (
    <Tarjeta relleno className="cc-tarjeta" style={{ marginBottom: 16 }}>
      <h2>{t("ccTitle")}</h2>
      <p className="muted small">{t("ccDesc")}</p>
      <ol className="cc-pasos small">
        <li>
          {t("ccPick")}
          {servidores !== null && servidores.length === 0 ? (
            <p className="muted" style={{ margin: "6px 0 0" }}>
              {t("ccNoServers")}
            </p>
          ) : (
            <div className="field cc-selector">
              <select
                aria-label={t("ccPickLabel")}
                value={elegido}
                onChange={(e) => setElegido(e.target.value)}
                disabled={servidores === null}
              >
                {(servidores ?? []).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}
        </li>
        <li>{t("ccStep1")}</li>
        <li>
          {t("ccStepConfig")}
          <div className="cc-opciones">
            <div className="field">
              <label htmlFor="cc-sistema">{t("ccOsLabel")}</label>
              <select
                id="cc-sistema"
                value={sistema}
                onChange={(e) => esSistema(e.target.value) && setSistema(e.target.value)}
              >
                <option value="linux">{t("ccOsLinux")}</option>
                <option value="macos">{t("ccOsMac")}</option>
                <option value="windows-powershell">{t("ccOsWinPs")}</option>
                <option value="windows-bash">{t("ccOsWinBash")}</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="cc-modo">{t("ccModeLabel")}</label>
              <select
                id="cc-modo"
                value={modo}
                onChange={(e) => esModo(e.target.value) && setModo(e.target.value)}
              >
                <option value="simple">{t("ccModeSimple")}</option>
                <option value="oculto">{t("ccModeHidden")}</option>
              </select>
            </div>
          </div>
          <p className="muted small cc-ayuda-modo">
            {t(modo === "oculto" ? "ccModeHintHidden" : "ccModeHintSimple")}
          </p>
          {modo === "simple" && (
            <p className="muted small cc-ayuda-modo" data-testid="cc-ayuda-so">
              {t("ccOsHintSimple")}
            </p>
          )}
        </li>
        {servidor && (
          <li>
            {t(
              modo === "oculto"
                ? conAccess
                  ? "ccRunHiddenAccess"
                  : "ccRunHidden"
                : conAccess
                  ? "ccRunSimpleAccess"
                  : "ccRunSimple",
            )}
            <div className="cc-comando">
              <div className="cc-comando-barra">
                <span className="cc-comando-terminal" aria-hidden="true">
                  &gt;_ {terminalDe(sistema)}
                </span>
                <Boton pequeno variante="primary" onClick={copiar}>
                  {t("ccCopy")}
                </Boton>
              </div>
              <pre className="code" tabIndex={0}>
                {comando}
              </pre>
            </div>
            <p
              className={`cc-aviso small${modo === "oculto" ? "" : " cc-aviso-simple"}`}
              role="note"
            >
              <b aria-hidden="true">{modo === "oculto" ? "🔒 " : "⚠ "}</b>
              {t(modo === "oculto" ? "ccSecretoAviso" : "ccAvisoSimple")}
            </p>
          </li>
        )}
        <li>{t("ccStep3")}</li>
      </ol>
    </Tarjeta>
  );
}
