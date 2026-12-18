/**
 * The door of the MCP gateway (`/mcp/<slug>`): puts on the common wrapper (request identifier, errors in the
 * standard format, security headers) and calls authentication.
 *
 * First it AUTHENTICATES and authorises (`autenticar.ts`) and applies the per-token request limit (`limite.ts`); then the translator (`traductor.ts`) converts what
 * Claude Code says (Streamable HTTP) into what the MCP server understands (SSE) and returns its response.
 *
 * Unlike the panel API (`/api/v1`), there are NO cookies, no CSRF and no `Origin` check here:
 * the caller is a program (Claude Code) with a token in the `Authorization` header.
 */
import { registrarError } from "../registro";
import { randomUUID } from "node:crypto";
import type { Servidor } from "../http/contexto";
import { ErrorHttp, respuestaError } from "../http/errores";
import { registrarActividad } from "./actividad";
import { autenticarGateway } from "./autenticar";
import { LimitadorGateway, MAX_PETICIONES_EXTERNOS_POR_PERSONA_Y_MINUTO } from "./limite";
import { atenderMcp } from "./traductor";

/** One limiter per application server (in memory). Tests replace it with `fijarLimitador`. */
const limitadores = new WeakMap<Servidor, LimitadorGateway>();
function limitadorDe(srv: Servidor): LimitadorGateway {
  let l = limitadores.get(srv);
  if (!l) {
    l = new LimitadorGateway();
    limitadores.set(srv, l);
  }
  return l;
}
/** Limiter PER PERSON for calls to external servers. */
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
    // Per-token request limit: once the quota is exceeded, `429` with `Retry-After`, without touching the MCP server.
    // In addition, for an EXTERNAL server, a per-person cap (the sum of all their tokens and external servers).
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
      registrarError({
        request_id: requestId,
        error: e instanceof Error ? e.name : "desconocido",
      });
      r = respuestaError(new ErrorHttp(500, "internal_error"), requestId);
    } else {
      r = respuestaError(e, requestId);
      // No OAuth: the client only has to know that a "Bearer" token is needed.
      if (e.status === 401) r.headers.set("www-authenticate", 'Bearer realm="hesclusa"');
      if (e.status === 405) r.headers.set("allow", "POST");
    }
  }
  r.headers.set("x-request-id", requestId);
  r.headers.set("x-content-type-options", "nosniff");
  r.headers.set("cache-control", "no-store");
  return r;
}
