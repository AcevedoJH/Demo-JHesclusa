"use client";

/**
 * «Conectar Claude Code»: los pasos y el comando listo para copiar. Claude Code usa SU PROPIA
 * suscripción de Claude; el panel solo le da un token de gateway (ADR-011): nunca pide claves de
 * Anthropic. El comando lleva «<TOKEN>» como marcador: la persona pega el token que acaba de crear.
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import { useSesion } from "@/datos/sesion";
import type { ServidorMcp } from "@/datos/tipos";
import { GATEWAY_DETRAS_DE_ACCESS, URL_PUBLICA } from "@/configuracion/sitio";
import { useTexto } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";

/**
 * El comando que se copia. Va en el ámbito «user» (`--scope user`): así las credenciales se guardan en la
 * configuración privada de Claude Code de la persona y NO en un fichero del proyecto (`.mcp.json`), que podría
 * acabar en un repositorio. Las dos cabeceras de Cloudflare solo aparecen mientras el gateway esté detrás de Access
 * y SOLO para el titular (es quien tiene el token de servicio de Access); el resto de personas solo necesita su
 * token de gateway.
 */
export const comandoConectar = (slug: string, conAccess = false) =>
  `claude mcp add --scope user --transport http jhesclusa-${slug} ${URL_PUBLICA}/mcp/${slug}${
    conAccess && GATEWAY_DETRAS_DE_ACCESS
      ? ` --header "CF-Access-Client-Id: <CF_CLIENT_ID>" --header "CF-Access-Client-Secret: <CF_CLIENT_SECRET>"`
      : ""
  } --header "Authorization: Bearer <TOKEN>"`;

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
  const comando = servidor ? comandoConectar(servidor.slug, esTitular) : "";

  async function copiar() {
    avisar(t((await copiarAlPortapapeles(comando)) ? "ccCopied" : "errGeneric"));
  }

  return (
    <Tarjeta relleno style={{ marginBottom: 16 }}>
      <h2>{t("ccTitle")}</h2>
      <p className="muted small">{t("ccDesc")}</p>
      <ol
        className="small"
        style={{ margin: "10px 0 0", paddingLeft: 20, display: "grid", gap: 10 }}
      >
        <li>
          {t("ccPick")}
          {servidores !== null && servidores.length === 0 ? (
            <p className="muted" style={{ margin: "6px 0 0" }}>
              {t("ccNoServers")}
            </p>
          ) : (
            <div className="field" style={{ marginTop: 6, maxWidth: 360 }}>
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
        {servidor && (
          <li>
            {t("ccStep2")}
            <pre className="code" style={{ marginTop: 6 }}>
              {comando}
            </pre>
            <Boton pequeno style={{ marginTop: 6 }} onClick={copiar}>
              {t("ccCopy")}
            </Boton>
          </li>
        )}
        {esTitular && GATEWAY_DETRAS_DE_ACCESS && <li>{t("ccStepAccess")}</li>}
        <li>{t("ccStep3")}</li>
      </ol>
    </Tarjeta>
  );
}
