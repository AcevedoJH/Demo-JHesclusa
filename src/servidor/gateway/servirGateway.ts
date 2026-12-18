/**
 * Joins the gateway with Next: the files `src/app/mcp/[slug]/route.ts` do
 *     export const POST = servirGateway();
 * (Equivalent to `servir` of the panel API, but with another door: gateway token, no cookies.)
 */
import { registrarError } from "../registro";
import { randomUUID } from "node:crypto";
import { obtenerServidor } from "../arranque";
import { ErrorHttp, respuestaError } from "../http/errores";
import { pasarelaMcp } from "./pasarela";

export function servirGateway() {
  return async (
    req: Request,
    contexto?: { params?: Promise<Record<string, string>> },
  ): Promise<Response> => {
    // Reading something from the request marks it as dynamic (otherwise Next would try to prerender it at build time).
    req.headers.get("authorization");
    let srv;
    try {
      srv = await obtenerServidor();
    } catch (e) {
      registrarError({
        mensaje: "arranque_fallido",
        error: e instanceof Error ? e.message : "desconocido",
      });
      return respuestaError(new ErrorHttp(500, "internal_error"), randomUUID());
    }
    const params = (await contexto?.params) ?? {};
    return pasarelaMcp(req, srv, params.slug ?? "");
  };
}
