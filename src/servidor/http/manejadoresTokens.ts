/**
 * Manejadores de los tokens de gateway (`/api/v1/gateway-tokens`, doc 15 §2.5 y doc 30 §8).
 *
 * Un token de gateway es la credencial de Claude Code para llegar a los servidores MCP a través del panel.
 *  - El valor completo se devuelve SOLO al crearlo (con `Cache-Control: no-store`); en la base de datos solo
 *    queda su huella (SHA-256). Nunca vuelve a mostrarse ni aparece en la auditoría.
 *  - Crearlo exige sesión y el 2FA activado (doc 20 §3.5); listar y revocar solo exigen sesión (revocar nunca
 *    debe estar bloqueado).
 *  - Cada token tiene un ALCANCE: todos los servidores de la persona o una lista concreta. La interfaz habla
 *    de servidores por su nombre; aquí se guardan sus ids (así un cambio de nombre no rompe el token).
 *  - Todo es de la persona: un id de otra persona da `404`, igual que si no existiera.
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

/** Máximo de tokens ACTIVOS por persona (acota el daño de una cuenta comprometida y la tabla). */
export const MAX_TOKENS_ACTIVOS = 20;

type FilaToken = typeof tokensGateway.$inferSelect;

const Creacion = z
  .object({
    name: z.string().trim().min(1).max(80),
    scope: z.union([z.literal("all"), z.array(z.string().trim().min(1).max(120)).min(1).max(50)]),
    /** Días que vale el token (1–3650); `null` o ausente = no caduca. */
    expires_in_days: z.number().nullable().optional(),
    /** Días de antelación del aviso de caducidad (3, 7, 14 o 30); `null` o ausente = sin aviso. */
    warn_days: z.number().nullable().optional(),
  })
  .strict();

/** Lo que ve el navegador de un token: NUNCA la huella ni el valor. El alcance se muestra con NOMBRES. */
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

/** id → nombre de los servidores de la persona (para enseñar el alcance con nombres). */
async function nombresDeServidores(srv: Servidor, idUsuario: string): Promise<Map<string, string>> {
  const filas = await srv.bd
    .select({ id: servidoresMcp.id, nombre: servidoresMcp.nombre })
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, idUsuario));
  return new Map(filas.map((f) => [f.id, f.nombre]));
}

/** `GET /gateway-tokens`: los tokens de la persona (activos y revocados), los más nuevos primero. */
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

/** `POST /gateway-tokens` `{ name, scope }` (+ `Idempotency-Key`): crea un token y devuelve su valor UNA vez. */
export async function tokenCrear(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const [persona] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!persona) throw new ErrorHttp(401, "unauthenticated");
  // Un token da acceso a servidores que publican en tu nombre: se exige el 2FA a TODOS, no solo a quien administra.
  if (!(await tieneDosFactoresFuertes(srv.bd, persona.id)))
    throw new ErrorHttp(403, "two_factor_missing");

  const cuerpo = await leerJson(req, Creacion);
  const clave = req.headers.get("idempotency-key")?.trim() || null;
  if (clave !== null && clave.length > 200) {
    throw validacion([{ field: "idempotency-key", code: "too_long" }]);
  }

  // Un reintento con la misma clave NO crea otro token. El valor no se guardó, así que no se puede repetir:
  // se avisa con un 409 para que la persona revoque el token «perdido» y cree uno nuevo.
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
        // Un token caducado ya no cuenta: no se puede usar.
        or(isNull(tokensGateway.expiraEn), gt(tokensGateway.expiraEn, new Date())),
      ),
    );
  if (activos.length >= MAX_TOKENS_ACTIVOS) throw new ErrorHttp(409, "limit_reached");

  // Alcance: de nombres (lo que elige la persona) a ids. Un nombre desconocido o repetido no se adivina.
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
  // Avisar de una caducidad que no existe no tiene sentido.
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
  // Al pedir el aviso, la preferencia de la cuenta se activa sola (nunca se apaga sola).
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
    // El valor sale solo aquí: que ningún intermediario ni el navegador lo guarde.
    new Headers({ "cache-control": "no-store" }),
  );
}

/** `DELETE /gateway-tokens/:id`: revoca el token (deja de valer al instante). Repetirlo no cambia nada. */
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
 * `DELETE /gateway-tokens/:id/record`: borra del todo un token YA REVOCADO (para no arrastrar una lista interminable).
 * Un token activo no se borra (hay que revocarlo antes: así nadie borra por error uno que está en uso). Es de la
 * persona: el de otra o un id raro dan `404`. Repetirlo da `404` (ya no existe). Queda en la auditoría sin el valor.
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
