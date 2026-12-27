"use client";

/**
 * "Connect your agent" (Settings → Tokens and connection). An agent is always connected to ONE specific server, not to
 * the whole platform; hence the order:
 *   1. Choose the server.   2. Choose your agent.   3. ONLY that agent's steps appear.
 * Agents with no steps yet appear disabled with "Coming soon" (list in `configuracion/agentes.ts`).
 * On wide screens it has two columns (choices on the left, steps on the right).
 * ChatGPT needs the OAuth server to be active (off by default): while it is not, it appears disabled too.
 */
import { useEffect, useState } from "react";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { AGENTES, type IdAgente } from "@/configuracion/agentes";
import { useDatos } from "@/datos/fuente";
import type { ServidorMcp } from "@/datos/tipos";
import { useTexto } from "@/i18n/proveedor";
import { ConectarChatGPT } from "./ConectarChatGPT";
import { ConectarClaudeCode } from "./ConectarClaudeCode";
import { ConectarCodex } from "./ConectarCodex";
import { SelectoresComando } from "./SelectoresComando";
import { SesionConexion } from "./SesionConexion";
import { Boton } from "@/componentes/ui/Boton";
import { SelectorLista } from "@/componentes/ui/SelectorLista";

export function ConectarAgente() {
  const t = useTexto();
  const datos = useDatos();
  const [servidores, setServidores] = useState<ServidorMcp[] | null>(null);
  const [elegido, setElegido] = useState("");
  const [agente, setAgente] = useState<IdAgente | "">("");
  const [oauthActivo, setOauthActivo] = useState(false);
  const [sesion, setSesion] = useState(false);

  useEffect(() => {
    let vivo = true;
    datos.servidores.listar().then(
      (l) => {
        if (!vivo) return;
        setServidores(l);
        setElegido((antes) => antes || l[0]?.id || "");
      },
      () => vivo && setServidores([]),
    );
    // If it cannot be known, ChatGPT stays disabled (the prudent choice).
    datos.oauth.conexiones().then(
      (r) => vivo && setOauthActivo(r.activo),
      () => undefined,
    );
    return () => {
      vivo = false;
    };
  }, [datos]);

  const servidor = servidores?.find((s) => s.id === elegido);
  const disponible = (a: (typeof AGENTES)[number]) =>
    a.construido && (!a.requiereOauth || oauthActivo);

  return (
    <Tarjeta relleno style={{ marginBottom: 16 }} data-testid="conectar-agente">
      <div>
        <h2>{t("caTitle")}</h2>
        <p className="muted small">{t("caDesc")}</p>

        {servidores !== null && servidores.length === 0 ? (
          <p className="muted">{t("ccNoServers")}</p>
        ) : (
          <div className="ca-rejilla">
            <div className="ca-eleccion">
              <h3 className="ca-titulo-col">{t("caColConfig")}</h3>
              <div className="field ca-campo">
                <label htmlFor="ca-servidor">{t("caStepServer")}</label>
                <SelectorLista
                  id="ca-servidor"
                  valor={elegido}
                  onChange={setElegido}
                  disabled={servidores === null}
                  opciones={(servidores ?? []).map((x) => ({ valor: x.id, texto: x.nombre }))}
                />
              </div>
              <div className="field ca-campo">
                <label htmlFor="ca-agente">{t("caStepAgent")}</label>
                <SelectorLista
                  id="ca-agente"
                  valor={agente}
                  onChange={(v) => setAgente(v as IdAgente | "")}
                  marcador={t("caAgentPick")}
                  opciones={AGENTES.map((x) => ({
                    valor: x.id,
                    texto: disponible(x) ? x.nombre : `${x.nombre} — ${t("caSoon")}`,
                    deshabilitada: !disponible(x),
                  }))}
                />
              </div>
              {(agente === "claude-code" || agente === "codex") && (
                <SelectoresComando agente={agente} />
              )}
              {servidor && agente && (
                <p className="ca-resumen small" data-testid="ca-resumen">
                  <b>{t("caSummary")}</b> {AGENTES.find((x) => x.id === agente)?.nombre} →{" "}
                  {servidor.nombre}
                </p>
              )}
            </div>
            <div className="ca-pasos">
              <h3 className="ca-titulo-col">{t("caColResult")}</h3>
              {!agente && <p className="muted small">{t("caPickHint")}</p>}
              {servidor && (agente === "claude-code" || agente === "codex") && (
                <div className="ca-crear" data-testid="ca-crear">
                  <p className="muted small">{t("caCreateHint")}</p>
                  <Boton variante="primary" onClick={() => setSesion(true)}>
                    {t("caCreate")}
                  </Boton>
                </div>
              )}
              {servidor && agente === "claude-code" && <ConectarClaudeCode servidor={servidor} />}
              {servidor && agente === "codex" && <ConectarCodex servidor={servidor} />}
              {servidor && agente === "chatgpt" && <ConectarChatGPT servidor={servidor} />}
            </div>
          </div>
        )}
      </div>
      {sesion && servidor && (agente === "claude-code" || agente === "codex") && (
        <SesionConexion
          agente={agente}
          nombreAgente={AGENTES.find((x) => x.id === agente)?.nombre ?? agente}
          servidor={servidor}
          onFinalizar={() => setSesion(false)}
        />
      )}
    </Tarjeta>
  );
}
