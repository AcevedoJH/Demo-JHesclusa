"use client";

/**
 * Steps to connect Claude Code to ONE server (already chosen in "Connect your agent"), with the command ready to
 * copy (the person chooses their operating system and whether they want the simple command or the hidden-secrets
 * one; generation is in `lib/comandoClaudeCode.ts`). Claude Code uses ITS OWN Claude subscription; the panel only
 * gives it a gateway token: it never asks for Anthropic keys.
 */
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { useSesion } from "@/datos/sesion";
import type { ServidorMcp } from "@/datos/tipos";
import { GATEWAY_DETRAS_DE_ACCESS } from "@/configuracion/sitio";
import { useTexto } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";
import { comandoConectar, conToken, terminalDe } from "@/lib/comandoClaudeCode";
import { useConfigComando } from "./useConfigComando";

/** Is the signed-in person the owner? Only they need the Cloudflare Access headers. */
export function useEsTitular(): boolean {
  const { sesion } = useSesion();
  return sesion.estado === "autenticado" && sesion.usuario.rol === "owner";
}

export function ConectarClaudeCode({ servidor, token }: { servidor: ServidorMcp; token?: string }) {
  const t = useTexto();
  const avisar = useAviso();
  const esTitular = useEsTitular();
  const { sistema, modo } = useConfigComando();
  const conAccess = esTitular && GATEWAY_DETRAS_DE_ACCESS;

  const comando = conToken(
    comandoConectar(servidor.slug, { sistema, modo, titular: esTitular }),
    token,
  );

  async function copiar() {
    avisar(t((await copiarAlPortapapeles(comando)) ? "ccCopied" : "errGeneric"));
  }

  return (
    <div data-testid="conectar-claude-code">
      <p className="muted small">{t("ccDesc")}</p>
      <ol className="cc-pasos small">
        <li>
          {t(
            modo === "oculto"
              ? conAccess
                ? "ccRunHiddenAccess"
                : "ccRunHidden"
              : token
                ? "ccRunFilled"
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
          <p className={`cc-aviso small${modo === "oculto" ? "" : " cc-aviso-simple"}`} role="note">
            <b aria-hidden="true">{modo === "oculto" ? "🔒 " : "⚠ "}</b>
            {t(modo === "oculto" ? "ccSecretoAviso" : "ccAvisoSimple")}
          </p>
        </li>
        <li>{t("ccStep3")}</li>
      </ol>
    </div>
  );
}
