/**
 * Handlers for gateway tokens (`/api/v1/gateway-tokens`).
 *
 * A gateway token is the credential Claude Code uses to reach the MCP servers through the panel.
 *  - The full value is returned ONLY on creation (with `Cache-Control: no-store`); in the database only
 *    its fingerprint (SHA-256) remains. It is never shown again nor appears in the audit trail.
 *  - Creating one requires a session and 2FA enabled; listing and revoking only require a session (revoking must never
 *    be blocked).
 *  - Each token has a SCOPE: all of the person's servers or a specific list. The interface talks
 *    about servers by name; here their ids are stored (so a rename does not break the token).
 *  - Everything belongs to the person: another person's id gives `404`, same as if it did not exist.
 */
import { tieneDosFactoresFuertes } from "../auth/dosFactoresCorreo";
import { and, desc, eq, gt, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { activarAlertaToken } from "../ajustes/preferencias";
import { anotar } from "../auditoria";
import { antelacionValida, vigenciaValida } from "../mcp/tokenExterno";
import { servidoresMcp, tokensGateway, user } from "../bd/esquema";
import { generarToken, huellaDe } from "../gateway/tokens";
import {
  exigirSesion,
  ipDe,
  json,
  leerJson,
  sinContenido,
  type Parametros,
  type Servidor,
} from "./contexto";
import { ErrorHttp, noEncontrado, validacion } from "./errores";

/** Maximum ACTIVE tokens per person (bounds the damage of a compromised account and the table). */
export const MAX_TOKENS_ACTIVOS = 20;

type FilaToken = typeof tokensGateway.$inferSelect;

const Creacion = z
  .object({
    name: z.string().trim().min(1).max(80),
    scope: z.union([z.literal("all"), z.array(z.string().trim().min(1).max(120)).min(1).max(50)]),
    /** Days the token is valid (1–3650); `null` or absent = does not expire. */
    expires_in_days: z.number().nullable().optional(),
    /** Days of lead time for the expiry warning (3, 7, 14 or 30); `null` or absent = no warning. */
    warn_days: z.number().nullable().optional(),
  })
  .strict();

/** What the browser sees of a token: NEVER the fingerprint nor the value. The scope is shown with NAMES. */
function aRegistro(f: FilaToken, nombres: Map<string, string>) {
  return {
    id: f.id,
    name: f.nombre,
    scope: f.todos
      ? ("all" as const)
      : f.servidores.map((id) => nombres.get(id)).filter((n): n is string => n !== undefined),
    created_at: f.creadoEn.toISOString(),
    last_used_at: f.ultimoUso ? f.ultimoUso.toISOString() : null,
    status: f.revocadoEn
      ? ("revoked" as const)
      : f.expiraEn && f.expiraEn.getTime() <= Date.now()
        ? ("expired" as const)
        : ("active" as const),
    expires_at: f.expiraEn ? f.expiraEn.toISOString() : null,
    warn_days: f.avisoDias,
  };
}

/** id → name of the person's servers (to show the scope with names). */
async function nombresDeServidores(srv: Servidor, idUsuario: string): Promise<Map<string, string>> {
  const filas = await srv.bd
    .select({ id: servidoresMcp.id, nombre: servidoresMcp.nombre })
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, idUsuario));
  return new Map(filas.map((f) => [f.id, f.nombre]));
}

/** `GET /gateway-tokens`: the person's tokens (active and revoked), newest first. */
export async function tokensListar(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const filas = await srv.bd
    .select()
    .from(tokensGateway)
    .where(eq(tokensGateway.propietario, s.idUsuario))
    .orderBy(desc(tokensGateway.creadoEn));
  const nombres = await nombresDeServidores(srv, s.idUsuario);
  return json({ items: filas.map((f) => aRegistro(f, nombres)), next_cursor: null });
}

/** `POST /gateway-tokens` `{ name, scope }` (+ `Idempotency-Key`): creates a token and returns its value ONCE. */
export async function tokenCrear(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const [persona] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!persona) throw new ErrorHttp(401, "unauthenticated");
  // A token gives access to servers that publish on your behalf: 2FA is required for EVERYONE, not only whoever administers.
  if (!(await tieneDosFactoresFuertes(srv.bd, persona.id)))
    throw new ErrorHttp(403, "two_factor_missing");

  const cuerpo = await leerJson(req, Creacion);
  const clave = req.headers.get("idempotency-key")?.trim() || null;
  if (clave !== null && clave.length > 200) {
    throw validacion([{ field: "idempotency-key", code: "too_long" }]);
  }

  // A retry with the same key does NOT create another token. The value was not stored, so it cannot be repeated:
  // a 409 warns so the person revokes the "lost" token and creates a new one.
  if (clave !== null) {
    const [repetido] = await srv.bd
      .select({ id: tokensGateway.id })
      .from(tokensGateway)
      .where(
        and(eq(tokensGateway.propietario, s.idUsuario), eq(tokensGateway.claveIdempotencia, clave)),
      );
    if (repetido) throw new ErrorHttp(409, "already_created");
  }

  const activos = await srv.bd
    .select({ id: tokensGateway.id })
    .from(tokensGateway)
    .where(
      and(
        eq(tokensGateway.propietario, s.idUsuario),
        isNull(tokensGateway.revocadoEn),
        // An expired token no longer counts: it cannot be used.
        or(isNull(tokensGateway.expiraEn), gt(tokensGateway.expiraEn, new Date())),
      ),
    );
  if (activos.length >= MAX_TOKENS_ACTIVOS) throw new ErrorHttp(409, "limit_reached");

  // Scope: from names (what the person chooses) to ids. An unknown or repeated name is not guessed.
  let todos = false;
  const servidores: string[] = [];
  if (cuerpo.scope === "all") {
    todos = true;
  } else {
    const nombres = await nombresDeServidores(srv, s.idUsuario);
    for (const nombre of new Set(cuerpo.scope)) {
      const ids = [...nombres].filter(([, n]) => n === nombre).map(([id]) => id);
      if (ids.length === 0) throw validacion([{ field: "scope", code: "unknown_server" }]);
      if (ids.length > 1) throw validacion([{ field: "scope", code: "ambiguous_server" }]);
      servidores.push(ids[0]);
    }
  }

  const dias = cuerpo.expires_in_days ?? null;
  if (dias !== null && !vigenciaValida(dias))
    throw validacion([{ field: "expires_in_days", code: "invalid" }]);
  const aviso = cuerpo.warn_days ?? null;
  if (aviso !== null && !antelacionValida(aviso))
    throw validacion([{ field: "warn_days", code: "invalid" }]);
  // Warning about an expiry that does not exist makes no sense.
  if (aviso !== null && dias === null)
    throw validacion([{ field: "expires_in_days", code: "required" }]);
  const expiraEn = dias === null ? null : new Date(Date.now() + dias * 86_400_000);

  const token = generarToken();
  const [fila] = await srv.bd
    .insert(tokensGateway)
    .values({
      propietario: s.idUsuario,
      nombre: cuerpo.name,
      huella: huellaDe(token),
      todos,
      servidores,
      expiraEn,
      avisoDias: aviso,
      claveIdempotencia: clave,
    })
    .returning();
  // When asking for the warning, the account's preference is switched on by itself (never switched off by itself).
  if (aviso !== null) await activarAlertaToken(srv.bd, s.idUsuario, "gateway");
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "token_gateway.crear",
    referencia: fila.id,
    detalles: {
      alcance: todos ? "todos" : servidores.length,
      caduca_en_dias: dias,
      aviso_dias: aviso,
    },
    ip: ipDe(req),
  });
  const nombres = await nombresDeServidores(srv, s.idUsuario);
  return json(
    { token, record: aRegistro(fila, nombres) },
    201,
    // The value comes out only here: so that no intermediary nor the browser stores it.
    new Headers({ "cache-control": "no-store" }),
  );
}

/** `DELETE /gateway-tokens/:id`: revokes the token (it stops being valid instantly). Repeating it changes nothing. */
export async function tokenRevocar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const id = p.id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw noEncontrado();
  const [fila] = await srv.bd
    .select()
    .from(tokensGateway)
    .where(and(eq(tokensGateway.id, id), eq(tokensGateway.propietario, s.idUsuario)));
  if (!fila) throw noEncontrado();

  let actual = fila;
  if (!fila.revocadoEn) {
    [actual] = await srv.bd
      .update(tokensGateway)
      .set({ revocadoEn: new Date() })
      .where(eq(tokensGateway.id, id))
      .returning();
    await anotar(srv.bd, {
      actor: s.idUsuario,
      propietario: s.idUsuario,
      accion: "token_gateway.revocar",
      referencia: id,
      ip: ipDe(req),
    });
  }
  const nombres = await nombresDeServidores(srv, s.idUsuario);
  return json(aRegistro(actual, nombres));
}

/**
 * `DELETE /gateway-tokens/:id/record`: deletes for good a token ALREADY REVOKED (to avoid carrying an endless list).
 * An active token is not deleted (it must be revoked first: so nobody deletes one in use by mistake). It belongs to the
 * person: another's or an odd id gives `404`. Repeating it gives `404` (it no longer exists). It is recorded in the audit trail without the value.
 */
export async function tokenBorrar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const id = p.id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw noEncontrado();
  const [fila] = await srv.bd
    .select()
    .from(tokensGateway)
    .where(and(eq(tokensGateway.id, id), eq(tokensGateway.propietario, s.idUsuario)));
  if (!fila) throw noEncontrado();
  if (!fila.revocadoEn) throw new ErrorHttp(409, "not_revoked");
  await srv.bd
    .delete(tokensGateway)
    .where(and(eq(tokensGateway.id, id), eq(tokensGateway.propietario, s.idUsuario)));
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "token_gateway.borrar",
    referencia: id,
    ip: ipDe(req),
  });
  return sinContenido();
}
