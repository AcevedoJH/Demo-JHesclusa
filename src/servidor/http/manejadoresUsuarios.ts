/**
 * Platform users, as seen by the OWNER. It lets the "Measures" section find the person: list with search and a profile with their
 * measures history.
 *
 * PRIVACY: the owner sees WHO the person is, their role, their account state and when they last
 * connected. They do NOT see what they do on the platform nor their servers, and no credential, password hash
 * or session data ever comes out.
 */
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { permisosVigentes, resumenesVigentes, type ResumenPermisos } from "../admin/permisos";
import { anotar } from "../auditoria";
import {
  auditoria,
  declaracionesCuenta,
  invitaciones,
  medidasCuenta,
  senalesEvasion,
  user,
} from "../bd/esquema";
import { autorizar } from "./manejadoresCola";
import { exigirPermiso } from "./permisosAdmin";
import { ErrorHttp, noEncontrado, validacion } from "./errores";
import {
  exigirMutacion,
  ipDe,
  json,
  sinContenido,
  type Parametros,
  type Servidor,
} from "./contexto";

/** Owner only (and with 2FA, enforced by `autorizar`): a delegate can NOT (evasion data, for example). */
async function exigirTitular(req: Request, srv: Servidor) {
  const a = await autorizar(req, srv);
  if (a.rol !== "owner") throw new ErrorHttp(403, "forbidden");
  return a;
}

/** Owner or delegate with `users_view` (see the list and profile) or `users_manage` (which includes the former). */
const exigirVerUsuarios = (req: Request, srv: Servidor) =>
  exigirPermiso(req, srv, "users_view", "users_manage");
/** Owner or delegate with `users_manage`: see the activity log and, on other routes, suspend and reset 2FA. */
const exigirGestionarUsuarios = (req: Request, srv: Servidor) =>
  exigirPermiso(req, srv, "users_manage");

/**
 * Is it another administrator's account (or the owner's)? A delegate NEVER acts on them, not even with
 * `users_manage`: only the owner can touch administrators. Both the stored role AND the standing grants are checked
 * (a delegate with standing permissions is one even if their row says `user`).
 */
export async function esCuentaDeAdministracion(
  bd: Parameters<typeof permisosVigentes>[0],
  persona: { id: string; rol: string },
): Promise<boolean> {
  if (persona.rol !== "user") return true;
  return (await permisosVigentes(bd, persona.id)).length > 0;
}

const Consulta = z.object({
  q: z.string().trim().max(100).default(""),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(500).optional(),
});

/** Strips accents and lowercases, so that "maria" finds "María" (the database does the same below). */
export const sinTildes = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** The same normalisation, but done by PostgreSQL on the column (without the `unaccent` extension). */
const normalizada = (columna: unknown) =>
  sql`translate(lower(${columna}), 'áàäâéèëêíìïîóòöôúùüûñ', 'aaaaeeeeiiiioooouuuun')`;

const Cursor = z.object({ n: z.string(), i: z.string().min(1) });
function leerCursor(valor: string): { nombre: string; id: string } {
  try {
    const o = Cursor.parse(JSON.parse(Buffer.from(valor, "base64url").toString("utf8")));
    return { nombre: o.n, id: o.i };
  } catch {
    throw validacion([{ field: "cursor", code: "invalid" }]);
  }
}
const escribirCursor = (nombre: string, id: string) =>
  Buffer.from(JSON.stringify({ n: nombre, i: id })).toString("base64url");

/** Last time the person was connected: the most recent session (may not exist: never signed in or sessions were closed). */
// CAREFUL: names written by hand and qualified. Drizzle, in a single-table `select`, writes the columns WITHOUT
// a table ("id"), and inside the subselect that would point to `session.id` instead of `user.id`.
const ultimaConexion = sql<
  Date | string | null
>`(select max(s."updated_at") from "session" s where s."user_id" = "user"."id")`;

/**
 * Does the person have an authenticator app ALREADY confirmed? (the strong factor). With 2FA enabled: yes = app,
 * no = email code (same rule as `metodoDosFactores`; here in SQL to avoid one query per row).
 */
const aplicacionConfirmada = sql<boolean>`exists (select 1 from "two_factor" tf where tf."user_id" = "user"."id" and tf."verified" is not false)`;

export const resumen = (
  u: {
    id: string;
    name: string;
    email: string;
    rol: string;
    estado: string;
    avisosN: number;
    createdAt: Date;
    twoFactorEnabled: boolean | null;
    appConfirmada?: boolean | null;
    ultima: Date | string | null;
    senales: number | string;
    avisoInactividadEn?: Date | null;
    nombreCompleto?: string | null;
  },
  admin?: ResumenPermisos,
) => ({
  id: u.id,
  name: u.name,
  // Real name: only the owner sees it (administration list) and it only serves for moderation.
  full_name: u.nombreCompleto ?? null,
  email: u.email,
  // `admin` = delegate with some STANDING permission; if it expired or was revoked, they are shown as `user` again.
  role: admin && admin.permisos.length > 0 ? "admin" : u.rol,
  status: u.estado,
  warnings: u.avisosN,
  two_factor_enabled: u.twoFactorEnabled === true,
  // Second factor method (only so the owner can tell): `totp` = app, `email` = email code.
  two_factor_method: u.twoFactorEnabled === true ? (u.appConfirmada ? "totp" : "email") : null,
  joined_at: u.createdAt.toISOString(),
  last_seen_at: u.ultima ? new Date(u.ultima).toISOString() : null,
  // Possible evasion signals NOT reviewed: only a notice for the owner, never a measure.
  pending_evasion_signals: Number(u.senales),
  // STANDING delegated-administration permissions: empty if not a delegate or if they expired/were revoked.
  permissions: admin?.permisos ?? [],
  // Exact moment (ISO, with time) they expire; `null` = they do not expire or not a delegate.
  role_expires_at: admin?.caducaEn ? admin.caducaEn.toISOString() : null,
});

/**
 * What a delegate does NOT see of a person: their real name (it only serves moderation and the owner decides) and the
 * evasion-signals notice. The owner sees everything.
 */
export function paraQuien<T extends { full_name: string | null; pending_evasion_signals: number }>(
  rol: string,
  r: T,
): T {
  return rol === "owner" ? r : { ...r, full_name: null, pending_evasion_signals: 0 };
}

export const columnas = {
  id: user.id,
  name: user.name,
  email: user.email,
  rol: user.rol,
  estado: user.estado,
  avisosN: user.avisosN,
  createdAt: user.createdAt,
  twoFactorEnabled: user.twoFactorEnabled,
  appConfirmada: aplicacionConfirmada,
  ultima: ultimaConexion,
  avisoInactividadEn: user.avisoInactividadEn,
  nombreCompleto: user.nombreCompleto,
  senales: sql<number>`(select count(*) from "senales_evasion" se where se."cuenta" = "user"."id" and se."revisada_en" is null)`,
};

/**
 * `GET /admin/users?q=&limit=&cursor=`: people with an account, in alphabetical order, with search by name or email
 * (ignoring case and accents). Cursor pagination: stable even if accounts come or go while paging.
 */
export async function usuariosListar(req: Request, srv: Servidor): Promise<Response> {
  const a = await exigirVerUsuarios(req, srv);
  const q = Consulta.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success)
    throw validacion(q.error.issues.map((i) => ({ field: i.path.join("."), code: i.code })));
  const { limit } = q.data;
  const cursor = q.data.cursor ? leerCursor(q.data.cursor) : null;
  const buscado = sinTildes(q.data.q);
  const orden = sql`lower(${user.name})`;

  const filas = await srv.bd
    .select({ ...columnas, clave: sql<string>`lower(${user.name})` })
    .from(user)
    .where(
      and(
        // `strpos` looks for a LITERAL piece of text: wildcards (%, _) in a search mean nothing special.
        buscado
          ? sql`(strpos(${normalizada(user.name)}, ${buscado}) > 0 or strpos(${normalizada(user.email)}, ${buscado}) > 0)`
          : undefined,
        // "Row" comparison (name, id) to continue exactly where the previous page ended.
        cursor ? sql`(${orden}, ${user.id}) > (${cursor.nombre}, ${cursor.id})` : undefined,
      ),
    )
    .orderBy(asc(orden), asc(user.id))
    .limit(limit + 1);

  const pagina = filas.slice(0, limit);
  const ultima = pagina.at(-1);
  const permisos = await resumenesVigentes(
    srv.bd,
    pagina.map((u) => u.id),
  );
  return json({
    items: pagina.map((u) => paraQuien(a.rol, resumen(u, permisos.get(u.id)))),
    next_cursor: filas.length > limit && ultima ? escribirCursor(ultima.clave, ultima.id) : null,
  });
}

/** `GET /admin/users/:id`: a person's profile with their measures history (most recent first). */
export async function usuarioObtener(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await exigirVerUsuarios(req, srv);
  const esTitular = a.rol === "owner";
  const id = p.id ?? "";
  if (id.length < 1 || id.length > 200) throw noEncontrado();
  const [u] = await srv.bd.select(columnas).from(user).where(eq(user.id, id));
  if (!u) throw noEncontrado();
  const historial = await srv.bd
    .select()
    .from(medidasCuenta)
    .where(eq(medidasCuenta.cuenta, id))
    .orderBy(desc(medidasCuenta.creadaEn), desc(medidasCuenta.id))
    .limit(100);
  const declaraciones = await srv.bd
    .select()
    .from(declaracionesCuenta)
    .where(eq(declaracionesCuenta.cuenta, id))
    .orderBy(desc(declaracionesCuenta.creadaEn))
    .limit(50);
  // Evasion signals (IP matches) are the owner's ONLY: a delegate neither sees them nor knows they exist.
  const senales = !esTitular
    ? []
    : await srv.bd
        .select({
          s: senalesEvasion,
          tipo: medidasCuenta.tipo,
          origen: medidasCuenta.cuenta,
          medidaEn: medidasCuenta.creadaEn,
        })
        .from(senalesEvasion)
        .innerJoin(medidasCuenta, eq(medidasCuenta.id, senalesEvasion.medida))
        .where(eq(senalesEvasion.cuenta, id))
        .orderBy(desc(senalesEvasion.creadaEn));
  // Context to decide whether a signal is real or a false positive. ONLY existing data: nothing
  // new is stored and the IP is not shown. `invited_by_me`: true = you invited them; false = another person; null = there is no
  // invitation (account created another way).
  let invitadaPorMi: boolean | null = null;
  if (senales.length > 0) {
    const [inv] = await srv.bd
      .select({ creadaPor: invitaciones.creadaPor })
      .from(invitaciones)
      .where(eq(invitaciones.usadaPor, id))
      .limit(1);
    invitadaPorMi = inv ? inv.creadaPor === a.idUsuario : null;
  }
  const permisos = await resumenesVigentes(srv.bd, [u.id]);
  return json({
    ...paraQuien(a.rol, resumen(u, permisos.get(u.id))),
    // Can THIS person (owner or delegate) suspend, reactivate or reset 2FA on this account? A delegate
    // cannot with other administrators nor the owner. Only so the screen does not offer what the server would
    // reject (the real check is repeated on each action).
    manageable: esTitular || !(await esCuentaDeAdministracion(srv.bd, { id: u.id, rol: u.rol })),
    // Inactivity notice (12 months) delivered: date it was sent, or null if none.
    inactivity_notice_at: u.avisoInactividadEn ? u.avisoInactividadEn.toISOString() : null,
    // IP matches with penalised accounts: a lead to REVIEW, not proof (shared IPs, VPNs…).
    evasion_context:
      senales.length > 0
        ? {
            // How many DIFFERENT penalised accounts match: several usually indicates a shared network (office,
            // mobile data, VPN), not a specific person.
            distinct_sources: new Set(senales.map((x) => x.origen)).size,
            invited_by_me: invitadaPorMi,
          }
        : null,
    evasion_signals: senales.map(({ s, tipo, origen, medidaEn }) => ({
      id: s.id,
      level: s.nivel,
      reason: s.motivo,
      measure_id: s.medida,
      measure_type: tipo,
      source_account_id: origen,
      // Hours between the penalised account's measure and THIS account's sign-up (negative = it already existed before).
      hours_after_measure: Math.round((u.createdAt.getTime() - medidaEn.getTime()) / 3_600_000),
      created_at: s.creadaEn.toISOString(),
      reviewed_at: s.revisadaEn ? s.revisadaEn.toISOString() : null,
    })),
    // What the person wrote from their suspended or blocked account (for the human review).
    statements: declaraciones.map((d) => ({
      id: d.id,
      measure_id: d.medida,
      text: d.texto,
      created_at: d.creadaEn.toISOString(),
    })),
    // The interface shows no measure buttons on oneself (and the server does not accept them either).
    is_self: u.id === a.idUsuario,
    measures: historial.map((m) => ({
      id: m.id,
      type: m.tipo,
      category: m.categoria,
      explanation: m.explicacion,
      internal_note: m.notaInterna,
      from_status: m.estadoAnterior,
      to_status: m.estadoNuevo,
      warnings: m.avisosN,
      created_at: m.creadaEn.toISOString(),
      // Evidence that is not purged at 12 months (null if not marked).
      retention: m.conservarMotivo
        ? {
            reason: m.conservarMotivo,
            note: m.conservarNota,
            since: m.conservarEn?.toISOString() ?? null,
          }
        : null,
    })),
  });
}

/** `POST /admin/evasion-signals/:id/review`: the owner marks the signal as reviewed (nothing else changes). */
export async function senalRevisar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  exigirMutacion(req, srv);
  const a = await exigirTitular(req, srv);
  const id = p.id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw noEncontrado();
  const [f] = await srv.bd
    .update(senalesEvasion)
    .set({ revisadaPor: a.idUsuario, revisadaEn: new Date() })
    .where(and(eq(senalesEvasion.id, id), sql`${senalesEvasion.revisadaEn} is null`))
    .returning({ cuenta: senalesEvasion.cuenta });
  if (!f) {
    // Does it not exist, or was it already reviewed? The latter is a 409 so as not to confuse the owner.
    const [existe] = await srv.bd
      .select({ id: senalesEvasion.id })
      .from(senalesEvasion)
      .where(eq(senalesEvasion.id, id));
    if (!existe) throw noEncontrado();
    throw new ErrorHttp(409, "already_reviewed");
  }
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: f.cuenta,
    accion: "senal_evasion.revisar",
    referencia: id,
    ip: ipDe(req),
  });
  return sinContenido();
}

/**
 * `GET /admin/users/:id/activity` — activity log of ONE account, for the owner and for a
 * delegate with `users_manage` (without IP and only for regular accounts):
 * it serves to resolve the person's doubts or requests and to investigate (failed attempts, changes, etc.). The
 * person does NOT see this log (not even in "Download my data"). Each query is recorded
 * (`titular.ver_registro`). No contents or secrets: it is the audit trail (action, date, IP, reference).
 */
export async function usuarioRegistro(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await exigirGestionarUsuarios(req, srv);
  const esTitular = a.rol === "owner";
  const id = p.id ?? "";
  if (id.length < 1 || id.length > 200) throw noEncontrado();
  const [u] = await srv.bd.select({ id: user.id, rol: user.rol }).from(user).where(eq(user.id, id));
  if (!u) throw noEncontrado();
  // A delegate does not see the log of other administrators or of the owner.
  if (!esTitular && (await esCuentaDeAdministracion(srv.bd, u)))
    throw new ErrorHttp(403, "forbidden");
  const filas = await srv.bd
    .select()
    .from(auditoria)
    .where(eq(auditoria.propietario, id))
    .orderBy(desc(auditoria.cuando))
    .limit(200);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: id,
    accion: esTitular ? "titular.ver_registro" : "delegado.ver_registro",
    ip: ipDe(req),
  });
  return json({
    entries: filas.map((f) => ({
      id: f.id,
      at: f.cuando.toISOString(),
      action: f.accion,
      // Who did it, without exposing other people's ids: the person themself, you (the owner), the system or another/unknown person.
      actor:
        f.actor === id
          ? "self"
          : f.actor === a.idUsuario
            ? "owner"
            : f.actor === "sistema"
              ? "system"
              : f.actor === "desconocido"
                ? "unknown"
                : "other",
      // The IP is sensitive data: only the owner sees it.
      ip: esTitular ? f.ip : null,
      server: f.servidor,
      reference: f.referencia,
      details: f.detalles,
    })),
  });
}
