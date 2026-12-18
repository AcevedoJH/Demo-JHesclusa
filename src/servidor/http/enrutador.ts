/**
 * Common wrapper of every API route: request identifier, errors in the standard
 * format and security headers. The files in `src/app/api/` only call `manejar`.
 */
import { registrarError } from "../registro";
import { randomUUID } from "node:crypto";
import { exigirAccessAdmin } from "../seguridad/accessJwt";
import { ErrorHttp, respuestaError } from "./errores";
import { exigirMutacion, type Parametros, type Servidor } from "./contexto";

export type Manejador = (req: Request, srv: Servidor, params: Parametros) => Promise<Response>;

export async function manejar(
  req: Request,
  srv: Servidor,
  manejador: Manejador,
  params: Parametros = {},
): Promise<Response> {
  const requestId = req.headers.get("x-request-id")?.slice(0, 64) || randomUUID();
  try {
    // CSRF and origin for everything that modifies data, BEFORE looking at anything else.
    exigirMutacion(req, srv);
    // Cloudflare Access: on the administration API the JWT that Access adds is required (depending on ACCESS_MODO).
    await exigirAccessAdmin(req, srv.config, srv.clavesAccess);
    const r = await manejador(req, srv, params);
    r.headers.set("x-request-id", requestId);
    r.headers.set("x-content-type-options", "nosniff");
    return r;
  } catch (e) {
    if (e instanceof ErrorHttp) return respuestaError(e, requestId);
    // Unexpected error: it is logged WITHOUT the person's data and a generic answer is returned.
    registrarError({
      request_id: requestId,
      error: e instanceof Error ? e.name : "desconocido",
    });
    return respuestaError(new ErrorHttp(500, "internal_error"), requestId);
  }
}
