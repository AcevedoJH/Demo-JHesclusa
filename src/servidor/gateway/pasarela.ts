/**
 * La puerta del gateway MCP (`/mcp/<slug>`): pone el envoltorio común (identificador de petición, errores en
 * formato estándar, cabeceras de seguridad) y llama a la autenticación.
 *
 * Primero AUTENTICA y autoriza (`autenticar.ts`), aplica el límite de peticiones por token (`limite.ts`); después, el traductor (`traductor.ts`, paso 7.4) convierte lo
 * que dice Claude Code (Streamable HTTP) en lo que entiende el servidor MCP (SSE) y devuelve su respuesta.
 *
 * A diferencia de la API del panel (`/api/v1`), aquí NO hay cookies, ni CSRF, ni comprobación de `Origin`:
 * quien llama es un programa (Claude Code) con un token en la cabecera `Authorization`.
 */
import { randomUUID } from "node:crypto";
import type { Servidor } from "../http/contexto";
import { ErrorHttp, respuestaError } from "../http/errores";
import { registrarActividad } from "./actividad";
import { autenticarGateway } from "./autenticar";
import { LimitadorGateway, MAX_PETICIONES_EXTERNOS_POR_PERSONA_Y_MINUTO } from "./limite";
import { atenderMcp } from "./traductor";

/** Un limitador por servidor de la aplicación (en memoria). Las pruebas lo sustituyen con `fijarLimitador`. */
const limitadores = new WeakMap<Servidor, LimitadorGateway>();
function limitadorDe(srv: Servidor): LimitadorGateway {
  let l = limitadores.get(srv);
  if (!l) {
    l = new LimitadorGateway();
    limitadores.set(srv, l);
  }
  return l;
}
/** Limitador por PERSONA para las llamadas a servidores externos (BE-6, 6.9). */
const limitadoresExternos = new WeakMap<Servidor, LimitadorGateway>();
function limitadorExternosDe(srv: Servidor): LimitadorGateway {
  let l = limitadoresExternos.get(srv);
  if (!l) {
    l = new LimitadorGateway(MAX_PETICIONES_EXTERNOS_POR_PERSONA_Y_MINUTO);
    limitadoresExternos.set(srv, l);
  }
  return l;
}
export function fijarLimitadorExternos(srv: Servidor, l: LimitadorGateway): void {
  limitadoresExternos.set(srv, l);
}
export function fijarLimitador(srv: Servidor, l: LimitadorGateway): void {
  limitadores.set(srv, l);
}

export async function pasarelaMcp(req: Request, srv: Servidor, slug: string): Promise<Response> {
  const requestId = req.headers.get("x-request-id")?.slice(0, 64) || randomUUID();
  let r: Response;
  try {
    const ctx = await autenticarGateway(req, srv, slug);
    // Límite de peticiones por token (T8): pasada la cuota, `429` con `Retry-After`, sin tocar el servidor MCP.
    // Además, si es un servidor EXTERNO, tope por persona (suma de todos sus tokens y servidores externos).
    let cupo = limitadorDe(srv).intentar(ctx.token.id);
    if (cupo.permitido && ctx.servidor.origen === "external") {
      cupo = limitadorExternosDe(srv).intentar(ctx.token.propietario);
    }
    if (!cupo.permitido) {
      if (cupo.primeraVez) {
        await registrarActividad(srv.bd, {
          propietario: ctx.token.propietario,
          servidor: ctx.servidor.id,
          token: ctx.token.id,
          accion: "limitado",
          resultado: "limitado",
        });
      }
      throw new ErrorHttp(429, "rate_limited", { retryAfter: cupo.reintentarEnS });
    }
    r = await atenderMcp(req, srv, ctx);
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
      if (e.status === 405) r.headers.set("allow", "POST");
    }
  }
  r.headers.set("x-request-id", requestId);
  r.headers.set("x-content-type-options", "nosniff");
  r.headers.set("cache-control", "no-store");
  return r;
}
