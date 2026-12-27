"use client";

/**
 * Steps to connect ChatGPT to ONE server. ChatGPT uses NO command or token: the person pastes the server
 * URL into a form on the ChatGPT website, which opens our sign-in + consent screen.
 * The steps are the same on every plan; only a note says which plans do not allow it.
 * The server comes already chosen from "Connect your agent".
 */
import { useAviso } from "@/componentes/ui/Avisos";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { URL_PUBLICA } from "@/configuracion/sitio";
import { PLANES_CHATGPT } from "@/configuracion/planesChatGPT";
import type { ServidorMcp } from "@/datos/tipos";
import { useTexto } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";

export function ConectarChatGPT({ servidor }: { servidor: ServidorMcp }) {
  const t = useTexto();
  const avisar = useAviso();
  const url = `${URL_PUBLICA}/mcp/${servidor.slug}`;

  async function copiar() {
    avisar(t((await copiarAlPortapapeles(url)) ? "cgCopied" : "errGeneric"));
  }

  return (
    <div data-testid="conectar-chatgpt">
      <Alerta tipo="info" data-testid="cg-nota">
        {t("cgPlansNote", {
          sin: PLANES_CHATGPT.sinMcp.join(" / "),
          con: PLANES_CHATGPT.conMcp.join(", "),
        })}{" "}
        <span className="muted small">{t("cgChecked", { fecha: PLANES_CHATGPT.comprobado })}</span>
      </Alerta>
      <ol className="cc-pasos small">
        <li>{t("cgStep1")}</li>
        <li>{t("cgStep2")}</li>
        <li>{t("cgStep3")}</li>
        <li>
          {t("cgStep4")}
          <div className="cc-comando">
            <div className="cc-comando-barra">
              <span className="cc-comando-terminal">URL</span>
              <Boton pequeno variante="primary" onClick={copiar}>
                {t("cgCopy")}
              </Boton>
            </div>
            <pre className="code" tabIndex={0} data-testid="cg-url">
              {url}
            </pre>
          </div>
        </li>
        <li>{t("cgStep5")}</li>
        <li>{t("cgStep6")}</li>
      </ol>
      <p className="muted small">{t("cgAdminNote")}</p>
      <p className="muted small">{t("cgWebOnly")}</p>
    </div>
  );
}
