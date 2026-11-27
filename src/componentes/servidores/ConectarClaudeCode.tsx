"use client";

/**
 * «Conectar Claude Code»: los pasos y el comando listo para copiar. Claude Code usa SU PROPIA
 * suscripción de Claude; el panel solo le da un token de gateway (ADR-011): nunca pide claves de
 * Anthropic. El comando lleva «<TOKEN>» como marcador: la persona pega el token que acaba de crear.
 */
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { URL_PUBLICA } from "@/configuracion/sitio";
import { useTexto } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";

/** Dirección del gateway del servidor de ejemplo (la parte final es el «slug» del servidor). */
const COMANDO = `claude mcp add --transport http jahesclusa-instagram ${URL_PUBLICA}/mcp/instagram --header "Authorization: Bearer <TOKEN>"`;

export function ConectarClaudeCode() {
  const t = useTexto();
  const avisar = useAviso();

  async function copiar() {
    avisar(t((await copiarAlPortapapeles(COMANDO)) ? "ccCopied" : "errGeneric"));
  }

  return (
    <Tarjeta relleno style={{ marginBottom: 16 }}>
      <h2>{t("ccTitle")}</h2>
      <p className="muted small">{t("ccDesc")}</p>
      <ol
        className="small"
        style={{ margin: "10px 0 0", paddingLeft: 20, display: "grid", gap: 8 }}
      >
        <li>{t("ccStep1")}</li>
        <li>
          {t("ccStep2")}
          <pre className="code" style={{ marginTop: 6 }}>
            {COMANDO}
          </pre>
          <Boton pequeno style={{ marginTop: 6 }} onClick={copiar}>
            {t("ccCopy")}
          </Boton>
        </li>
        <li>{t("ccStep3")}</li>
      </ol>
    </Tarjeta>
  );
}
