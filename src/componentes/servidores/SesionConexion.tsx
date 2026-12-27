"use client";

/**
 * Connection session: creates a token ONLY for this server and shows, in a single
 * window, the token (only once) and your agent's commands already filled in with it. That way the token does not have to be kept
 * anywhere else between "create" and "copy the command".
 *
 * Since the token stays on screen, the window is closed ON PURPOSE: neither Escape nor clicking outside closes it, and
 * "Finish connection" must be pressed for it to disappear (from the screen and from the page's memory).
 *  - While open, the token is watched: when the agent uses it for the first time, "Connected!" appears.
 *  - Finishing before seeing the connection asks for confirmation (the token cannot be seen again).
 *  - If left open, after 10 minutes the token hides itself and only the finish button remains.
 *  - "Cancel this token and configure again" (discreet, on the left) revokes the token and closes, in case the person
 *    made a mistake and wants to change something; only offered while the agent has not connected.
 *  - Reloading or closing the tab with the token on screen asks for confirmation.
 */
import { useEffect, useRef, useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Modal } from "@/componentes/ui/Modal";
import type { IdAgente } from "@/configuracion/agentes";
import { useDatos } from "@/datos/fuente";
import { ErrorFuente } from "@/datos/errores";
import type { ServidorMcp, TokenGateway } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import { useTexto } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";
import { ConectarClaudeCode } from "./ConectarClaudeCode";
import { ConectarCodex } from "./ConectarCodex";
import { EVENTO_TOKENS } from "./TokensGateway";
import { useTokensPorDefecto } from "./useTokensPorDefecto";

/** Minutes with the token on screen before hiding it. */
export const MINUTOS_TOKEN_VISIBLE = 10;
/** How often (seconds) to check whether the agent has used the token. */
const SEGUNDOS_VIGILANCIA = 4;

interface Props {
  agente: Extract<IdAgente, "claude-code" | "codex">;
  nombreAgente: string;
  servidor: ServidorMcp;
  /** The session is closed (the token is no longer in memory). */
  onFinalizar: () => void;
  /** Tests only: shorter times than the real ones. */
  tiempos?: { vigilanciaSeg?: number; visibleMin?: number };
}

export function SesionConexion({ agente, nombreAgente, servidor, onFinalizar, tiempos }: Props) {
  const vigilanciaSeg = tiempos?.vigilanciaSeg ?? SEGUNDOS_VIGILANCIA;
  const visibleMin = tiempos?.visibleMin ?? MINUTOS_TOKEN_VISIBLE;
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const defectos = useTokensPorDefecto();
  const [token, setToken] = useState<string | null>(null);
  const [registro, setRegistro] = useState<TokenGateway | null>(null);
  const [conectado, setConectado] = useState(false);
  const [oculto, setOculto] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  // Created ONCE (also with the development double mount).
  const creando = useRef(false);
  const avisoFin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (creando.current || defectos === null) return;
    creando.current = true;
    const dias = defectos.gatewayDias;
    datos.tokens
      .crear(`${nombreAgente} · ${servidor.nombre}`.slice(0, 80), [servidor.nombre], {
        dias,
        avisoDias: dias === null ? null : defectos.gatewayAvisoDias,
      })
      .then((creado) => {
        setToken(creado.token);
        setRegistro(creado.registro);
        window.dispatchEvent(new Event(EVENTO_TOKENS));
      })
      .catch((err) => {
        // The server repeats the 2FA requirement even if the interface already checked it.
        avisar(
          err instanceof ErrorFuente && err.codigo === "sin_2fa"
            ? t("need2faToken")
            : t(claveDeError(err)),
        );
        onFinalizar();
      });
  }, [defectos, datos, nombreAgente, servidor, avisar, t, onFinalizar]);

  // Watch: has the agent used the token yet?
  useEffect(() => {
    if (!registro || conectado) return;
    const id = window.setInterval(() => {
      datos.tokens.listar().then(
        (lista) => {
          if (lista.find((x) => x.id === registro.id)?.ultimoUso) setConectado(true);
        },
        () => undefined,
      );
    }, vigilanciaSeg * 1000);
    return () => window.clearInterval(id);
  }, [registro, conectado, datos, vigilanciaSeg]);

  // Hides itself if left open.
  useEffect(() => {
    if (token === null) return;
    const id = window.setTimeout(() => setOculto(true), visibleMin * 60_000);
    return () => window.clearTimeout(id);
  }, [token, visibleMin]);

  // With the token on screen, reloading or closing the tab asks for confirmation.
  useEffect(() => {
    if (token === null || oculto) return;
    const avisarSalida = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", avisarSalida);
    return () => window.removeEventListener("beforeunload", avisarSalida);
  }, [token, oculto]);

  // When the "finish anyway?" notice appears, focus moves to its safe button ("Keep connecting"), without moving the
  // scroll: the notice appears right where the pressed button was.
  useEffect(() => {
    if (confirmando) {
      avisoFin.current
        ?.querySelector<HTMLButtonElement>("button:not(.danger)")
        ?.focus({ preventScroll: true });
      // Only if the notice (taller than the button) would fall off screen, scroll just enough to see it whole:
      // never to the top of the window.
      avisoFin.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    }
  }, [confirmando]);

  /** "Finish": direct if the connection was already seen (or the token is already hidden); otherwise it asks first. */
  function intentarFinalizar() {
    if (conectado || oculto || token === null) onFinalizar();
    else setConfirmando(true);
  }

  /**
   * "Cancel this token and configure again": REVOKES the newly created token (no connection was seen, so it
   * breaks nothing) and closes the window to change the settings. That way no orphan active token is left.
   */
  async function cancelarToken() {
    try {
      if (registro) await datos.tokens.revocar(registro.id);
      window.dispatchEvent(new Event(EVENTO_TOKENS));
      avisar(t("caCancelled"));
      onFinalizar();
    } catch (err) {
      avisar(t(claveDeError(err)));
    }
  }

  async function copiarToken() {
    if (token) avisar(t((await copiarAlPortapapeles(token)) ? "caTokenCopied" : "errGeneric"));
  }

  const visible = token !== null && !oculto;

  return (
    <Modal
      abierto
      titulo={t("caSesionTitle", { agente: nombreAgente })}
      onCerrar={intentarFinalizar}
      soloConBoton
      etiquetaCerrar={t("caCloseX")}
      ancho="min(860px, 100%)"
    >
      <div data-testid="sesion-conexion">
        {token === null && (
          <p className="muted" role="status">
            {t("cargando")}
          </p>
        )}
        {oculto && (
          <Alerta tipo="warn" data-testid="sesion-oculta">
            {t("caHidden", { min: Math.round(visibleMin) })}
          </Alerta>
        )}
        {visible && (
          <>
            <Alerta tipo="warn">{t("caSesionWarn")}</Alerta>
            <p className="small" style={{ margin: "12px 0 4px" }}>
              <b>{t("caTokenLabel")}</b>
            </p>
            <div className="cc-comando">
              <div className="cc-comando-barra">
                <span className="cc-comando-terminal">{t("caTokenLabel")}</span>
                <Boton pequeno variante="primary" onClick={copiarToken}>
                  {t("copyToken")}
                </Boton>
              </div>
              <pre className="code" tabIndex={0} data-testid="sesion-token">
                {token}
              </pre>
            </div>
            <h3 className="ca-titulo-col" style={{ marginTop: 18 }}>
              {t("caColResult")}
            </h3>
            {agente === "claude-code" ? (
              <ConectarClaudeCode servidor={servidor} token={token} />
            ) : (
              <ConectarCodex servidor={servidor} token={token} />
            )}
          </>
        )}

        {token !== null && (
          <Alerta
            tipo={conectado ? "ok" : "info"}
            data-testid="sesion-estado"
            style={{ marginTop: 14 }}
          >
            {conectado ? t("caConnected") : t("caWaiting")}
          </Alerta>
        )}

        {confirmando ? (
          <div ref={avisoFin} style={{ scrollMarginBottom: 24 }}>
            <Alerta tipo="warn" data-testid="sesion-confirmar" style={{ marginTop: 14 }}>
              {t("caFinishAsk")}
              <div className="actions" style={{ border: 0, marginTop: 8 }}>
                <Boton variante="danger" onClick={onFinalizar}>
                  {t("caFinishYes")}
                </Boton>
                <Boton onClick={() => setConfirmando(false)}>{t("caKeep")}</Boton>
              </div>
            </Alerta>
          </div>
        ) : (
          <div className="sesion-acciones">
            {/* "Finish" goes first in the code (keyboard order and, on mobile, on top); "Cancel" is discreet and stays
                at the opposite end (left on wide screens, at the very bottom on mobile). */}
            <Boton
              variante={conectado || oculto ? "primary" : "normal"}
              onClick={intentarFinalizar}
            >
              {t("caFinish")}
            </Boton>
            {!conectado && registro && !oculto && (
              <Boton
                pequeno
                className="sesion-cancelar"
                onClick={() => void cancelarToken()}
                data-testid="sesion-cancelar"
              >
                {t("caCancel")}
              </Boton>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
