"use client";

/**
 * «Conectar Claude Code»: los pasos y el comando listo para copiar. Claude Code usa SU PROPIA
 * suscripción de Claude; el panel solo le da un token de gateway (ADR-011): nunca pide claves de
 * Anthropic. El comando lleva «<TOKEN>» como marcador: la persona pega el token que acaba de crear.
 */
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { GATEWAY_DETRAS_DE_ACCESS, URL_PUBLICA } from "@/configuracion/sitio";
import { useTexto } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";

/**
 * El comando que se copia. Va en el ámbito «user» (`--scope user`): así las credenciales se guardan en la
 * configuración privada de Claude Code de la persona y NO en un fichero del proyecto (`.mcp.json`), que podría
 * acabar en un repositorio. Las dos cabeceras de Cloudflare solo aparecen mientras el gateway esté detrás de Access.
 */
const CABECERAS_ACCESS = GATEWAY_DETRAS_DE_ACCESS
  ? ` --header "CF-Access-Client-Id: <CF_CLIENT_ID>" --header "CF-Access-Client-Secret: <CF_CLIENT_SECRET>"`
  : "";
/** El comando para conectar un servidor concreto (su `slug` es la parte final de su dirección `/mcp/<slug>`). */
export const comandoConectar = (slug: string) =>
  `claude mcp add --scope user --transport http jhesclusa-${slug} ${URL_PUBLICA}/mcp/${slug}${CABECERAS_ACCESS} --header "Authorization: Bearer <TOKEN>"`;
/** El de la pantalla de tokens: sin servidor concreto, la persona sustituye <SLUG> por el de su servidor. */
const COMANDO = comandoConectar("<SLUG>");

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
        {GATEWAY_DETRAS_DE_ACCESS && <li>{t("ccStepAccess")}</li>}
        <li>{t("ccStep3")}</li>
      </ol>
    </Tarjeta>
  );
}
