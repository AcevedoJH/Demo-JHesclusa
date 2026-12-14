/**
 * Manejadores del control del gateway por servidor (BE-7, paso 7.5; doc 15):
 *   - `GET/PUT /servers/:sid/tool-policy`: qué herramientas del servidor puede usar un agente.
 *   - `GET /servers/:sid/activity`: qué ha hecho el agente (solo metadatos; se conserva 90 días).
 * Todo es de la persona dueña del servidor: el de otra persona da `404`, igual que si no existiera.
 * Cambiar la política exige el 2FA (decide qué puede hacer un agente con tus servidores) y queda en la auditoría.
 */
import { tieneDosFactoresFuertes } from "../auth/dosFactoresCorreo";
import { and, desc, eq, lt, or } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { actividadGateway, servidoresMcp, tokensGateway, user } from "../bd/esquema";
import { exigirSesion, ipDe, json, leerJson, type Parametros, type Servidor } from "./contexto";
import { ErrorHttp, noEncontrado, validacion } from "./errores";

type FilaServidor = typeof servidoresMcp.$inferSelect;

/** El servidor de la persona (cualquier tipo), o `404`. */
async function servidorPropio(
  srv: Servidor,
  idUsuario: string,
  sid: string,
): Promise<FilaServidor> {
  if (!/^[0-9a-f-]{36}$/i.test(sid)) throw noEncontrado();
  const [fila] = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(and(eq(servidoresMcp.id, sid), eq(servidoresMcp.propietario, idUsuario)));
  if (!fila) throw noEncontrado();
  return fila;
}

/** `GET /servers/:sid/tool-policy` → `{ allowed: string[] | null }` (`null` = todas las herramientas). */
export async function politicaObtener(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const fila = await servidorPropio(srv, s.idUsuario, p.sid ?? "");
  return json({ allowed: fila.herramientasPermitidas ?? null });
}

const Politica = z
  .object({
    allowed: z
      .union([z.null(), z.array(z.string().trim().min(1).max(120)).max(100)])
      .transform((v) => (v === null ? null : [...new Set(v)])),
  })
  .strict();

/** `PUT /servers/:sid/tool-policy` `{ allowed: string[] | null }`: fija las herramientas permitidas. */
export async function politicaGuardar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const [persona] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!persona) throw new ErrorHttp(401, "unauthenticated");
  if (!(await tieneDosFactoresFuertes(srv.bd, persona.id)))
    throw new ErrorHttp(403, "two_factor_missing");
  const fila = await servidorPropio(srv, s.idUsuario, p.sid ?? "");
  const { allowed } = await leerJson(req, Politica);
  await srv.bd
    .update(servidoresMcp)
    .set({ herramientasPermitidas: allowed })
    .where(eq(servidoresMcp.id, fila.id));
  await anotar(srv.bd, {
    actor: s.idUsuario,
    propietario: s.idUsuario,
    accion: "servidor.politica_herramientas",
    servidor: fila.id,
    detalles: { herramientas: allowed === null ? "todas" : allowed.length },
    ip: ipDe(req),
  });
  return json({ allowed });
}

/** Cursor opaco de la lista de actividad: el último elemento visto (fecha + id). */
function codificarCursor(cuando: Date, id: string): string {
  return Buffer.from(JSON.stringify({ c: cuando.toISOString(), i: id })).toString("base64url");
}
const Cursor = z.object({ c: z.string().datetime(), i: z.string().uuid() });
function leerCursor(valor: string): { cuando: Date; id: string } {
  try {
    const o = Cursor.parse(JSON.parse(Buffer.from(valor, "base64url").toString("utf8")));
    return { cuando: new Date(o.c), id: o.i };
  } catch {
    throw validacion([{ field: "cursor", code: "invalid" }]);
  }
}

/** `GET /servers/:sid/activity?limit=&cursor=`: actividad del gateway en ese servidor, la más reciente primero. */
export async function actividadListar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const fila = await servidorPropio(srv, s.idUsuario, p.sid ?? "");
  const url = new URL(req.url);
  const limiteCrudo = url.searchParams.get("limit");
  const limite = limiteCrudo === null ? 50 : Number(limiteCrudo);
  if (!Number.isInteger(limite) || limite < 1 || limite > 100) {
    throw validacion([{ field: "limit", code: "out_of_range" }]);
  }
  const cursorCrudo = url.searchParams.get("cursor");
  const cursor = cursorCrudo ? leerCursor(cursorCrudo) : null;

  const filas = await srv.bd
    .select({
      id: actividadGateway.id,
      cuando: actividadGateway.cuando,
      token: actividadGateway.token,
      nombreToken: tokensGateway.nombre,
      accion: actividadGateway.accion,
      herramienta: actividadGateway.herramienta,
      resultado: actividadGateway.resultado,
      duracionMs: actividadGateway.duracionMs,
      codigo: actividadGateway.codigo,
    })
    .from(actividadGateway)
    .leftJoin(tokensGateway, eq(actividadGateway.token, tokensGateway.id))
    .where(
      and(
        eq(actividadGateway.propietario, s.idUsuario),
        eq(actividadGateway.servidor, fila.id),
        cursor
          ? or(
              lt(actividadGateway.cuando, cursor.cuando),
              and(eq(actividadGateway.cuando, cursor.cuando), lt(actividadGateway.id, cursor.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(actividadGateway.cuando), desc(actividadGateway.id))
    .limit(limite + 1);

  const hayMas = filas.length > limite;
  const pagina = hayMas ? filas.slice(0, limite) : filas;
  const ultima = pagina[pagina.length - 1];
  return json({
    items: pagina.map((f) => ({
      id: f.id,
      at: f.cuando.toISOString(),
      token_id: f.token,
      // Si el token se borró, el historial se queda sin nombre.
      token_name: f.nombreToken ?? null,
      action: f.accion,
      tool: f.herramienta,
      result: f.resultado,
      duration_ms: f.duracionMs,
      code: f.codigo,
    })),
    next_cursor: hayMas && ultima ? codificarCursor(ultima.cuando, ultima.id) : null,
  });
}
