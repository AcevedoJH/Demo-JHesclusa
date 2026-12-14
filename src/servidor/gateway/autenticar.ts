/**
 * Autenticación del GATEWAY MCP (`/mcp/<slug>`, doc 02 y ADR-011): comprueba que quien llama trae un token de
 * gateway válido y que ese token da acceso al servidor pedido.
 *
 * Reglas:
 *  - Solo vale `Authorization: Bearer jhes_…`. NUNCA la cookie de sesión del panel (y, al revés, un token de
 *    gateway no sirve en la API del panel): son dos credenciales distintas para dos usos distintos.
 *  - Un token desconocido, mal formado o REVOCADO recibe EXACTAMENTE la misma respuesta (`401`): quien lo
 *    prueba no averigua si alguna vez existió.
 *  - El servidor se busca entre los de LA PERSONA dueña del token: un `slug` de otra persona da `404`.
 *  - Si el token no incluye ese servidor en su alcance: `403 token_scope`.
 *  - «Último uso» se actualiza como mucho una vez por minuto (evita una escritura por cada llamada).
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

/** Última vez que se anotó un acceso denegado de cada tipo, por token y servidor. */
const ultimoAvisoDenegado = new Map<string, number>();

/** Anota en Actividad un acceso denegado, como mucho una vez por minuto, token, servidor y motivo (un agente que insiste no llena la tabla). */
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

/** Cada cuánto como máximo se escribe el «último uso» de un token. */
export const REFRESCO_ULTIMO_USO_MS = 60_000;

/** Largo exacto de un token válido: prefijo + 43 caracteres (32 bytes en base64url). */
const LARGO_TOKEN = PREFIJO_TOKEN.length + 43;

/** El token de `Authorization: Bearer …`, o `null` si falta o no tiene la forma de un token nuestro. */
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
  // Revocado o CADUCADO: misma respuesta que un token desconocido.
  if (!token || token.revocadoEn) throw noAutenticado();
  if (token.expiraEn && token.expiraEn.getTime() <= ahora()) throw noAutenticado();

  // Cuenta SUSPENDIDA por moderación (BE-6, 6.8): sus tokens no sirven a ningún servidor (los externos son de
  // terceros y no se les sigue enviando nada en nombre de una cuenta suspendida). Misma respuesta para todos.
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

  // Servidor EXTERNO desactivado por el titular para todos, o en un dominio bloqueado (BE-6, 6.8): el agente no lo
  // usa aunque la persona lo tenga conectado y firmado. Se anota en Actividad (con el mismo control de frecuencia).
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

  // Servidor DESCONECTADO por la persona (ADR-031): el agente no puede usarlo (sus tokens siguen vivos y vuelven a
  // servir al reconectarlo). Se anota en Actividad, como mucho una vez por minuto y token (un agente que insiste
  // no llena la tabla).
  if (!servidor.conectado) {
    await anotarAccesoDenegado(srv, token, servidor, "server_disconnected", ahora());
    throw new ErrorHttp(503, "server_disconnected");
  }

  // Servidor EXTERNO que cambió sus herramientas desde que la persona firmó: no se usa hasta que lo reconfirme
  // (BE-6, 6.6). Se anota en Actividad (con el mismo control de frecuencia).
  if (servidor.origen === "external" && servidor.requiereReconfirmacion) {
    await anotarAccesoDenegado(srv, token, servidor, "reconfirmation_required", ahora());
    throw new ErrorHttp(403, "reconfirmation_required");
  }

  // Último uso: solo si nunca se usó o hace más de un minuto (un UPDATE condicional, sin leer antes).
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
