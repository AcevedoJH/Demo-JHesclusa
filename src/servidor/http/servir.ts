/**
 * Une una ruta de la tabla `RUTAS` con el servidor ya arrancado. Los archivos `route.ts` de Next son:
 *     export const POST = servir("POST /auth/login");
 */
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
    // Con «Cache Components», Next intenta PRERRENDERIZAR en la compilación los GET que no tocan datos de
    // la petición. Esta API es siempre dinámica (cookies, base de datos): leer una cabecera de la
    // petición lo deja claro desde el principio, y así no se arranca nada durante `next build`.
    req.headers.get("cookie");
    let srv;
    try {
      srv = await obtenerServidor();
    } catch (e) {
      // Falta configuración o la base de datos no responde: se dice «error interno», sin detalles.
      console.error(
        JSON.stringify({
          nivel: "error",
          mensaje: "arranque_fallido",
          error: e instanceof Error ? e.message : "desconocido",
        }),
      );
      return respuestaError(new ErrorHttp(500, "internal_error"), randomUUID());
    }
    // Los parámetros de la ruta (`/servers/[sid]/posts/[id]`) los entrega Next como una promesa.
    const params = (await contexto?.params) ?? {};
    return manejar(req, srv, RUTAS[clave], params);
  };
}
