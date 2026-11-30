/**
 * Une el gateway con Next: los archivos `src/app/mcp/[slug]/route.ts` hacen
 *     export const POST = servirGateway();
 * (Equivale a `servir` de la API del panel, pero con otra puerta: token de gateway, sin cookies.)
 */
import { randomUUID } from "node:crypto";
import { obtenerServidor } from "../arranque";
import { ErrorHttp, respuestaError } from "../http/errores";
import { pasarelaMcp } from "./pasarela";

export function servirGateway() {
  return async (
    req: Request,
    contexto?: { params?: Promise<Record<string, string>> },
  ): Promise<Response> => {
    // Leer algo de la petición la marca como dinámica (si no, Next intentaría prerrenderizarla al compilar).
    req.headers.get("authorization");
    let srv;
    try {
      srv = await obtenerServidor();
    } catch (e) {
      console.error(
        JSON.stringify({
          nivel: "error",
          mensaje: "arranque_fallido",
          error: e instanceof Error ? e.message : "desconocido",
        }),
      );
      return respuestaError(new ErrorHttp(500, "internal_error"), randomUUID());
    }
    const params = (await contexto?.params) ?? {};
    return pasarelaMcp(req, srv, params.slug ?? "");
  };
}
