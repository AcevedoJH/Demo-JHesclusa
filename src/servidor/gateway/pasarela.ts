/**
 * La puerta del gateway MCP (`/mcp/<slug>`): pone el envoltorio común (identificador de petición, errores en
 * formato estándar, cabeceras de seguridad) y llama a la autenticación.
 *
 * Estado (BE-7, paso 7.3): AUTENTICA y autoriza, pero todavía NO reenvía nada al servidor MCP (eso es el
 * traductor del paso 7.4): con un token válido contesta `501 gateway_not_ready`.
 *
 * A diferencia de la API del panel (`/api/v1`), aquí NO hay cookies, ni CSRF, ni comprobación de `Origin`:
 * quien llama es un programa (Claude Code) con un token en la cabecera `Authorization`.
 */
import { randomUUID } from "node:crypto";
import type { Servidor } from "../http/contexto";
import { ErrorHttp, respuestaError } from "../http/errores";
import { autenticarGateway } from "./autenticar";

export async function pasarelaMcp(req: Request, srv: Servidor, slug: string): Promise<Response> {
  const requestId = req.headers.get("x-request-id")?.slice(0, 64) || randomUUID();
  let r: Response;
  try {
    await autenticarGateway(req, srv, slug);
    // 7.4: aquí irá el traductor Streamable HTTP ⇄ SSE hacia el servidor MCP.
    throw new ErrorHttp(501, "gateway_not_ready");
  } catch (e) {
    if (!(e instanceof ErrorHttp)) {
      console.error(
        JSON.stringify({
          nivel: "error",
          request_id: requestId,
          error: e instanceof Error ? e.name : "desconocido",
        }),
      );
      r = respuestaError(new ErrorHttp(500, "internal_error"), requestId);
    } else {
      r = respuestaError(e, requestId);
      // Sin OAuth: el cliente solo debe saber que hace falta un token «Bearer».
      if (e.status === 401) r.headers.set("www-authenticate", 'Bearer realm="hesclusa"');
    }
  }
  r.headers.set("x-request-id", requestId);
  r.headers.set("x-content-type-options", "nosniff");
  r.headers.set("cache-control", "no-store");
  return r;
}
