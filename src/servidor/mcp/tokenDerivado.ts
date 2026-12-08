/**
 * Token de administración DERIVADO por ámbito: el panel NUNCA envía el secreto maestro del MCP multiuso; envía, en
 * cada petición, un token calculado a partir de él y de a qué se refiere la petición (doc 37, «B con D»).
 *
 *     token = hex( HMAC-SHA256( clave = maestro, mensaje = "mcp-admin-v1:" + ámbito ) )
 *
 *   - ámbito = el `profile_id` del servidor (todas las rutas con `X-Profile-Id` y `/profiles/{id}…`);
 *   - ámbito = `service` para el alta de perfiles (`POST /profiles`) y `GET /status`.
 *
 * Un token filtrado por un log o un proxy solo sirve para SU ámbito y no permite sacar el maestro.
 * DEBE coincidir con `Multipurpose-MCP/src/seguridad/tokenAdmin.ts` (hay un vector de prueba común en el doc 37).
 */
import { createHmac } from "node:crypto";

export const AMBITO_SERVICIO = "service";

const PREFIJO = "mcp-admin-v1:";

/** Forma de un `profile_id` del MCP multiuso. */
export const FORMATO_PERFIL_MCP = /^prf_[A-Za-z0-9_-]{22}$/;

export function derivarTokenAdmin(maestro: string, ambito: string): string {
  return createHmac("sha256", maestro).update(`${PREFIJO}${ambito}`).digest("hex");
}
