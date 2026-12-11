/**
 * Envoltorio común de todas las rutas de la API: identificador de petición, errores en formato
 * estándar y cabeceras de seguridad. Los archivos de `src/app/api/` solo llaman a `manejar`.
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
    // CSRF y origen para todo lo que modifica, ANTES de mirar nada más.
    exigirMutacion(req, srv);
    // Cloudflare Access (ADR-025): en la API de administración se exige el JWT que Access añade (según ACCESS_MODO).
    await exigirAccessAdmin(req, srv.config, srv.clavesAccess);
    const r = await manejador(req, srv, params);
    r.headers.set("x-request-id", requestId);
    r.headers.set("x-content-type-options", "nosniff");
    return r;
  } catch (e) {
    if (e instanceof ErrorHttp) return respuestaError(e, requestId);
    // Error inesperado: se registra SIN datos de la persona y se contesta algo genérico.
    registrarError({
      request_id: requestId,
      error: e instanceof Error ? e.name : "desconocido",
    });
    return respuestaError(new ErrorHttp(500, "internal_error"), requestId);
  }
}
