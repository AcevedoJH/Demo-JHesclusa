/**
 * Authentication of the MCP GATEWAY (`/mcp/<slug>`): checks that the caller brings a valid gateway token and that
 * this token gives access to the requested server.
 *
 * Rules:
 *  - Only `Authorization: Bearer jhes_…` is valid. NEVER the panel's session cookie (and, the other way round, a gateway
 *    token is no use on the panel API): they are two different credentials for two different uses.
 *  - An unknown, malformed or REVOKED token gets EXACTLY the same response (`401`): whoever
 *    tries it cannot find out whether it ever existed.
 *  - The server is looked up among those of the PERSON who owns the token: a `slug` of another person gives `404`.
 *  - If the token does not include that server in its scope: `403 token_scope`.
 *  - "Last use" is updated at most once a minute (avoids a write per call).
 */
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { servidoresMcp, tokensGateway, user } from "../bd/esquema";
import { hostEstaBloqueado } from "../seguridad/hostsBloqueados";
import type { Servidor } from "../http/contexto";
import { ErrorHttp, noAutenticado, noEncontrado } from "../http/errores";
import { registrarActividad } from "./actividad";
import { huellaDe, PREFIJO_TOKEN } from "./tokens";

type FilaToken = typeof tokensGateway.$inferSelect;
type FilaServidor = typeof servidoresMcp.$inferSelect;

export interface ContextoGateway {
  token: FilaToken;
  servidor: FilaServidor;
}

/** Last time a denied access of each kind was recorded, per token and server. */
const ultimoAvisoDenegado = new Map<string, number>();

/** Records a denied access in Activity, at most once per minute, token, server and reason (an agent that insists does not fill the table). */
async function anotarAccesoDenegado(
  srv: Servidor,
  token: FilaToken,
  servidor: FilaServidor,
  codigo: string,
  t: number,
): Promise<void> {
  const clave = `${token.id}:${servidor.id}:${codigo}`;
  if (t - (ultimoAvisoDenegado.get(clave) ?? 0) < REFRESCO_ULTIMO_USO_MS) return;
  ultimoAvisoDenegado.set(clave, t);
  await registrarActividad(srv.bd, {
    propietario: token.propietario,
    servidor: servidor.id,
    token: token.id,
    accion: "acceso",
    resultado: "denegado",
    codigo,
  });
}

/** How often at most a token's "last use" is written. */
export const REFRESCO_ULTIMO_USO_MS = 60_000;

/** Exact length of a valid token: prefix + 43 characters (32 bytes in base64url). */
const LARGO_TOKEN = PREFIJO_TOKEN.length + 43;

/** The token from `Authorization: Bearer …`, or `null` if it is missing or does not have the shape of one of ours. */
function tokenDe(req: Request): string | null {
  const m = /^Bearer ([A-Za-z0-9_-]+)$/i.exec(req.headers.get("authorization")?.trim() ?? "");
  const valor = m?.[1];
  if (!valor || valor.length !== LARGO_TOKEN || !valor.startsWith(PREFIJO_TOKEN)) return null;
  return valor;
}

export async function autenticarGateway(
  req: Request,
  srv: Servidor,
  slug: string,
  ahora: () => number = Date.now,
): Promise<ContextoGateway> {
  const valor = tokenDe(req);
  if (!valor) throw noAutenticado();

  const [token] = await srv.bd
    .select()
    .from(tokensGateway)
    .where(eq(tokensGateway.huella, huellaDe(valor)));
  // Revoked or EXPIRED: same response as an unknown token.
  if (!token || token.revocadoEn) throw noAutenticado();
  if (token.expiraEn && token.expiraEn.getTime() <= ahora()) throw noAutenticado();

  // Account SUSPENDED by moderation: its tokens serve no server (external ones belong to
  // third parties and nothing more is sent on behalf of a suspended account). Same response for everybody.
  const [persona] = await srv.bd
    .select({ suspendidoEn: user.suspendidoEn })
    .from(user)
    .where(eq(user.id, token.propietario));
  if (!persona || persona.suspendidoEn) throw new ErrorHttp(403, "account_suspended");

  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug)) throw noEncontrado();
  const [servidor] = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(and(eq(servidoresMcp.propietario, token.propietario), eq(servidoresMcp.slug, slug)));
  if (!servidor) throw noEncontrado();

  if (!token.todos && !token.servidores.includes(servidor.id)) {
    throw new ErrorHttp(403, "token_scope");
  }

  // EXTERNAL server disabled by the owner for everybody, or on a blocked domain: the agent does not
  // use it even if the person has it connected and signed. It is recorded in Activity (with the same rate control).
  if (servidor.origen === "external") {
    const bloqueado = servidor.desactivadoPorTitular
      ? "server_disabled"
      : servidor.host && (await hostEstaBloqueado(srv.bd, servidor.host))
        ? "host_blocked"
        : null;
    if (bloqueado) {
      await anotarAccesoDenegado(srv, token, servidor, bloqueado, ahora());
      throw new ErrorHttp(403, bloqueado);
    }
  }

  // Server DISCONNECTED by the person: the agent cannot use it (its tokens stay alive and serve again
  // when reconnected). It is recorded in Activity, at most once per minute and token (an agent that insists
  // does not fill the table).
  if (!servidor.conectado) {
    await anotarAccesoDenegado(srv, token, servidor, "server_disconnected", ahora());
    throw new ErrorHttp(503, "server_disconnected");
  }

  // EXTERNAL server that changed its tools since the person signed: it is not used until they re-confirm.
  // It is recorded in Activity (with the same rate control).
  if (servidor.origen === "external" && servidor.requiereReconfirmacion) {
    await anotarAccesoDenegado(srv, token, servidor, "reconfirmation_required", ahora());
    throw new ErrorHttp(403, "reconfirmation_required");
  }

  // Last use: only if it was never used or more than a minute ago (a conditional UPDATE, with no read first).
  const t = ahora();
  await srv.bd
    .update(tokensGateway)
    .set({ ultimoUso: new Date(t) })
    .where(
      and(
        eq(tokensGateway.id, token.id),
        or(
          isNull(tokensGateway.ultimoUso),
          lt(tokensGateway.ultimoUso, new Date(t - REFRESCO_ULTIMO_USO_MS)),
        ),
      ),
    );
  return { token, servidor };
}
