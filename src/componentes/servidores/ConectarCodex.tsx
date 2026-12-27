"use client";

/**
 * Steps to connect Codex (OpenAI) to ONE server (already chosen in "Connect your agent"). Codex keeps the token in an
 * environment variable (not in the command): that is why there are two commands, see `lib/comandoCodex.ts`. The
 * alternative of editing `~/.codex/config.toml` is shown too. Codex uses ITS OWN OpenAI account; JHesclusa never asks for it.
 */
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { GATEWAY_DETRAS_DE_ACCESS } from "@/configuracion/sitio";
import type { ServidorMcp } from "@/datos/tipos";
import { useTexto } from "@/i18n/proveedor";
import { conToken, terminalDe } from "@/lib/comandoClaudeCode";
import { comandoAnadir, comandoVariable, configToml } from "@/lib/comandoCodex";
import { copiarAlPortapapeles } from "@/lib/copiar";
import { useEsTitular } from "./ConectarClaudeCode";
import { useConfigComando } from "./useConfigComando";

/** Box with a copyable text and its button (same look as in Claude Code). */
function CajaCopiable({
  etiqueta,
  texto,
  textoBoton,
  alCopiar,
}: {
  etiqueta: string;
  texto: string;
  textoBoton: string;
  alCopiar: (texto: string) => void;
}) {
  return (
    <div className="cc-comando">
      <div className="cc-comando-barra">
        <span className="cc-comando-terminal" aria-hidden="true">
          {etiqueta}
        </span>
        <Boton pequeno variante="primary" onClick={() => alCopiar(texto)}>
          {textoBoton}
        </Boton>
      </div>
      <pre className="code" tabIndex={0}>
        {texto}
      </pre>
    </div>
  );
}

export function ConectarCodex({ servidor, token }: { servidor: ServidorMcp; token?: string }) {
  const t = useTexto();
  const avisar = useAviso();
  const esTitular = useEsTitular();
  const { sistema, modo } = useConfigComando();
  const conAccess = esTitular && GATEWAY_DETRAS_DE_ACCESS;

  async function copiar(texto: string) {
    avisar(t((await copiarAlPortapapeles(texto)) ? "ccCopied" : "errGeneric"));
  }

  return (
    <div data-testid="conectar-codex">
      <p className="muted small">{t("cxDesc")}</p>
      <ol className="cc-pasos small">
        <li>
          {t(modo === "oculto" ? "cxVarHidden" : token ? "cxVarFilled" : "cxVarSimple")}
          <CajaCopiable
            etiqueta={`>_ ${terminalDe(sistema)}`}
            texto={conToken(comandoVariable({ sistema, modo }), token)}
            textoBoton={t("ccCopy")}
            alCopiar={copiar}
          />
          <p className={`cc-aviso small${modo === "oculto" ? "" : " cc-aviso-simple"}`} role="note">
            <b aria-hidden="true">{modo === "oculto" ? "🔒 " : "⚠ "}</b>
            {t(modo === "oculto" ? "cxHiddenNote" : "ccAvisoSimple")}
          </p>
        </li>
        <li>
          {conAccess ? t("cxAddAccess") : t("cxAdd")}
          {!conAccess && (
            <CajaCopiable
              etiqueta={`>_ ${terminalDe(sistema)}`}
              texto={comandoAnadir(servidor.slug)}
              textoBoton={t("ccCopy")}
              alCopiar={copiar}
            />
          )}
          <p className="muted small">{t("cxToml")}</p>
          <CajaCopiable
            etiqueta="~/.codex/config.toml"
            texto={configToml(servidor.slug, { titular: esTitular })}
            textoBoton={t("cxCopyToml")}
            alCopiar={copiar}
          />
        </li>
        <li>{t("cxStepCheck")}</li>
      </ol>
      <p className="muted small">{t("cxSameTerminal")}</p>
    </div>
  );
}
