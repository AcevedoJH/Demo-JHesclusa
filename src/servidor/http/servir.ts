/**
 * Joins a route of the `RUTAS` table to the already started server. Next's `route.ts` files are:
 *     export const POST = servir("POST /auth/login");
 */
import { registrarError } from "../registro";
import { randomUUID } from "node:crypto";
import { obtenerServidor } from "../arranque";
import { manejar } from "./enrutador";
import { ErrorHttp, respuestaError } from "./errores";
import { RUTAS, type ClaveRuta } from "./rutas";

export function servir(clave: ClaveRuta) {
  return async (
    req: Request,
    contexto?: { params?: Promise<Record<string, string>> },
  ): Promise<Response> => {
    // With "Cache Components", Next tries to PRERENDER at build time the GETs that touch no request data.
    // This API is always dynamic (cookies, database): reading a request header makes that
    // clear from the start, so nothing is started during `next build`.
    req.headers.get("cookie");
    let srv;
    try {
      srv = await obtenerServidor();
    } catch (e) {
      // Missing configuration or the database does not answer: "internal error" is said, without details.
      registrarError({
        mensaje: "arranque_fallido",
        error: e instanceof Error ? e.message : "desconocido",
      });
      return respuestaError(new ErrorHttp(500, "internal_error"), randomUUID());
    }
    // The route parameters (`/servers/[sid]/posts/[id]`) are delivered by Next as a promise.
    const params = (await contexto?.params) ?? {};
    return manejar(req, srv, RUTAS[clave], params);
  };
}
