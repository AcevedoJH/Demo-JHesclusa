/**
 * Administration token DERIVED per scope: the panel NEVER sends the multipurpose MCP's master secret; on every
 * request it sends a token computed from it and from what the request refers to.
 *
 *     token = hex( HMAC-SHA256( key = master, message = "mcp-admin-v1:" + scope ) )
 *
 *   - scope = the server's `profile_id` (all the routes with `X-Profile-Id` and `/profiles/{id}…`);
 *   - scope = `service` for profile registration (`POST /profiles`) and `GET /status`.
 *
 * A token leaked through a log or a proxy only works for ITS scope and does not let the master be recovered.
 * It MUST match `Multipurpose-MCP/src/seguridad/tokenAdmin.ts` (there is a shared test vector).
 */
import { createHmac } from "node:crypto";

export const AMBITO_SERVICIO = "service";

const PREFIJO = "mcp-admin-v1:";

/** Shape of a multipurpose MCP `profile_id`. */
export const FORMATO_PERFIL_MCP = /^prf_[A-Za-z0-9_-]{22}$/;

export function derivarTokenAdmin(maestro: string, ambito: string): string {
  return createHmac("sha256", maestro).update(`${PREFIJO}${ambito}`).digest("hex");
}
