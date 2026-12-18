/**
 * Closed-beta invitations, as seen by the OWNER:
 *   - `GET    /admin/invitations`                      list with the state, and the active users (beta cap).
 *   - `POST   /admin/invitations`                      creates: generates link + code, tries to send the email and
 *                                                      returns the CODE ONLY ONCE.
 *   - `POST   /admin/invitations/:id/resend`           resends the link (max 3 resends, 10 min wait).
 *   - `POST   /admin/invitations/:id/regenerate-code`  new code (the previous stops working), only once.
 *   - `DELETE /admin/invitations/:id`                  revokes.
 *   - `DELETE /admin/invitations/:id/permanent`        deletes a revoked or expired one for good (clean up the list).
 *
 * The owner and delegates with a standing `invitations` permission (inviting an ADMINISTRATOR is owner-only). Of the token and the code only
 * their fingerprints are stored. While the panel has no email provider, if the message could not be delivered the
 * response also carries `link` (ONCE) so the owner can get it to the person through another channel.
 */
import { randomUUID } from "node:crypto";
import { and, count, eq, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { correosBloqueados, invitaciones, user } from "../bd/esquema";
import { huellaCorreo, normalizarCorreo } from "../moderacion/huellaCorreo";
import { cadenaLimpia } from "../moderacion/texto";
import { generarCodigo, generarToken, hashToken, hmacCodigo } from "../invitaciones/credenciales";
import { mensajeInvitacion } from "../invitaciones/mensaje";
import { expandirPermisos, PERMISOS_ADMIN } from "../admin/permisos";
import { exigirPermiso } from "./permisosAdmin";
import { ErrorHttp, noEncontrado, validacion } from "./errores";
import {
  idiomaDe,
  ipDe,
  json,
  leerJson,
  sinContenido,
  type Parametros,
  type Servidor,
} from "./contexto";

/** Beta caps. */
export const MAX_USUARIOS_ACTIVOS = 20;
export const MAX_INVITACIONES_PENDIENTES = 10;
/** A link is sent once on creation and can be RE-sent up to 3 times, with 10 minutes between sends. */
export const MAX_REENVIOS = 3;
export const ESPERA_REENVIO_MS = 10 * 60_000;
const DIA_MS = 86_400_000;

/**
 * Owner or delegate with a standing permission. Two levels: `invitations_send` = see the list, create
 * (regular-user invitations ONLY) and resend; `invitations_manage` = also regenerate the code, revoke and delete.
 */
const exigirEnviar = (req: Request, srv: Servidor) =>
  exigirPermiso(req, srv, "invitations_send", "invitations_manage");
const exigirGestionar = (req: Request, srv: Servidor) =>
  exigirPermiso(req, srv, "invitations_manage");

type Fila = typeof invitaciones.$inferSelect;

/** What the browser sees: never the token nor the code (nor their fingerprints). */
const aApi = (f: Fila) => ({
  id: f.id,
  email: f.email ?? "",
  note: f.nota ?? "",
  status: f.estado,
  expires_on: f.caducaEn.toISOString().slice(0, 10),
  sends: f.envios,
  role: f.rol,
  permissions: f.permisosAdmin,
  // Exact moment (ISO, with time) when the invited administrator's permissions expire; `null` = they do not expire.
  role_expires_at: f.adminCaducaEn ? f.adminCaducaEn.toISOString() : null,
});

/** ISO instant with zone (`2026-12-18T15:30:00.000Z`): the browser converts to local time. */
const Instante = z.string().datetime({ offset: true });
const Crear = z
  .object({
    email: z.string().trim().min(3).max(254).email(),
    note: cadenaLimpia(z.string().max(200)).default(""),
    days: z.number().int().min(1).max(7),
    role: z.enum(["user", "admin"]),
    permissions: z.array(z.enum(PERMISOS_ADMIN)).max(PERMISOS_ADMIN.length).default([]),
    role_expires_at: Instante.nullable().default(null),
  })
  .strict();

/** Marks as expired the pending ones whose deadline passed (done when listing and before acting: no cron needed). */
async function caducarVencidas(srv: Servidor) {
  await srv.bd
    .update(invitaciones)
    .set({ estado: "expired" })
    .where(and(eq(invitaciones.estado, "pending"), lt(invitaciones.caducaEn, new Date())));
}

async function activos(srv: Servidor): Promise<number> {
  const [r] = await srv.bd.select({ n: count() }).from(user).where(eq(user.estado, "active"));
  return r?.n ?? 0;
}

async function cargar(srv: Servidor, id: string): Promise<Fila> {
  // An id that is not a UUID cannot exist: 404 without reaching the database.
  if (!z.string().uuid().safeParse(id).success) throw noEncontrado();
  const [f] = await srv.bd.select().from(invitaciones).where(eq(invitaciones.id, id));
  if (!f) throw noEncontrado();
  return f;
}

/** Sign-up link. The token is in the URL only here and in the email; `GET /register` removes it from the address bar. */
/** States in which the invitation can no longer be used and can therefore be deleted for good. */
const ESTADOS_BORRABLES = ["revoked", "expired", "locked", "used"];

const enlaceDe = (srv: Servidor, token: string) => `${srv.origenPanel}/register?i=${token}`;

/** Tries to send the email with the link; if there is no provider it returns the link to be delivered by hand. */
async function entregar(srv: Servidor, req: Request, f: Fila, token: string) {
  const enlace = enlaceDe(srv, token);
  let entregado = false;
  try {
    // The name of whoever created the invitation goes in the email ("Javier has invited you…"). If that account no longer exists,
    // the email goes out with neutral wording.
    const [quien] = await srv.bd
      .select({ nombre: user.name })
      .from(user)
      .where(eq(user.id, f.creadaPor));
    ({ entregado } = await srv.correo.enviar(
      mensajeInvitacion(
        f.email ?? "",
        enlace,
        srv.origenPanel,
        f.caducaEn,
        idiomaDe(req),
        quien?.nombre ?? null,
      ),
    ));
  } catch {
    entregado = false; // a provider failure must not lose the invitation
  }
  return entregado ? { delivered: true } : { delivered: false, link: enlace };
}

export async function invitacionesListar(req: Request, srv: Servidor): Promise<Response> {
  await exigirEnviar(req, srv);
  await caducarVencidas(srv);
  const filas = await srv.bd
    .select()
    .from(invitaciones)
    .orderBy(sql`${invitaciones.creadaEn} desc`);
  return json({ invitations: filas.map(aApi), active_users: await activos(srv) });
}

export async function invitacionCrear(req: Request, srv: Servidor): Promise<Response> {
  const a = await exigirEnviar(req, srv);
  const c = await leerJson(req, Crear);
  // Nobody promotes themself: inviting an ADMINISTRATOR is the owner's business.
  if (c.role === "admin" && a.rol !== "owner") throw new ErrorHttp(403, "forbidden");
  const nota = c.note.trim();
  // A delegate needs at least one permission and a future expiry date (or none).
  if (c.role === "admin" && c.permissions.length === 0)
    throw validacion([{ field: "permissions", code: "too_small" }]);
  let adminCaducaEn: Date | null = null;
  if (c.role === "admin" && c.role_expires_at !== null) {
    adminCaducaEn = new Date(c.role_expires_at);
    if (Number.isNaN(adminCaducaEn.getTime()) || adminCaducaEn.getTime() <= Date.now())
      throw validacion([{ field: "role_expires_at", code: "invalid_date" }]);
  }

  await caducarVencidas(srv);
  const email = normalizarCorreo(c.email);
  const huella = huellaCorreo(srv.claveSello, email);

  // Beta caps.
  const [pendientes] = await srv.bd
    .select({ n: count() })
    .from(invitaciones)
    .where(eq(invitaciones.estado, "pending"));
  if ((pendientes?.n ?? 0) >= MAX_INVITACIONES_PENDIENTES)
    throw new ErrorHttp(409, "limit_reached", { limit: "pending_invitations" });
  if ((await activos(srv)) >= MAX_USUARIOS_ACTIVOS)
    throw new ErrorHttp(409, "limit_reached", { limit: "active_users" });

  // The owner can know why not: email already registered, blocked, or with a live invitation.
  const [yaCuenta] = await srv.bd.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (yaCuenta) throw new ErrorHttp(409, "already_registered");
  const [bloqueado] = await srv.bd
    .select({ categoria: correosBloqueados.categoria, desde: correosBloqueados.creadoEn })
    .from(correosBloqueados)
    .where(eq(correosBloqueados.huella, huella));
  // Block detection: ONLY the owner receives the category and date, which is what makes the button
  // "Lift the block and invite again" appear on their screen. A delegate sees the usual "cannot invite".
  if (bloqueado)
    throw new ErrorHttp(
      409,
      "email_blocked",
      a.rol === "owner"
        ? {
            blocked: {
              category: bloqueado.categoria,
              since: bloqueado.desde.toISOString().slice(0, 10),
            },
          }
        : {},
    );
  const [viva] = await srv.bd
    .select({ id: invitaciones.id })
    .from(invitaciones)
    .where(and(eq(invitaciones.huellaCorreo, huella), eq(invitaciones.estado, "pending")));
  if (viva) throw new ErrorHttp(409, "invitation_exists");

  const id = randomUUID();
  const token = generarToken();
  const codigo = generarCodigo();
  const [f] = await srv.bd
    .insert(invitaciones)
    .values({
      id,
      email,
      huellaCorreo: huella,
      tokenHash: hashToken(token),
      codigoHmac: hmacCodigo(srv.claveSello, id, codigo),
      rol: c.role,
      permisosAdmin: c.role === "admin" ? expandirPermisos(c.permissions) : [],
      adminCaducaEn,
      creadaPor: a.idUsuario,
      caducaEn: new Date(Date.now() + c.days * DIA_MS),
      nota: nota === "" ? null : nota,
    })
    .returning();
  // Audit: metadata only (never the email, the token or the code).
  await anotar(srv.bd, {
    actor: a.idUsuario,
    accion: "invitacion.crear",
    referencia: id,
    detalles: { rol: c.role, dias: c.days },
    ip: ipDe(req),
  });
  const entrega = await entregar(srv, req, f!, token);
  return json({ invitation: aApi(f!), code: codigo, ...entrega }, 201);
}

export async function invitacionReenviar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await exigirEnviar(req, srv);
  await caducarVencidas(srv);
  const f = await cargar(srv, p.id ?? "");
  if (f.estado !== "pending") throw new ErrorHttp(409, "invalid_state");
  if (f.envios - 1 >= MAX_REENVIOS) throw new ErrorHttp(409, "limit_reached", { limit: "resends" });
  const espera = f.ultimoEnvioEn.getTime() + ESPERA_REENVIO_MS - Date.now();
  if (espera > 0)
    throw new ErrorHttp(429, "rate_limited", { retryAfter: Math.ceil(espera / 1000) });

  // The token cannot be recovered (only its hash is stored): to resend, a NEW ONE is issued and the previous stops working.
  const token = generarToken();
  const [g] = await srv.bd
    .update(invitaciones)
    .set({ tokenHash: hashToken(token), envios: f.envios + 1, ultimoEnvioEn: new Date() })
    .where(
      and(
        eq(invitaciones.id, f.id),
        eq(invitaciones.estado, "pending"),
        eq(invitaciones.envios, f.envios),
      ),
    )
    .returning();
  if (!g) throw new ErrorHttp(409, "invalid_state"); // another request got there first
  await anotar(srv.bd, {
    actor: a.idUsuario,
    accion: "invitacion.reenviar",
    referencia: f.id,
    ip: ipDe(req),
  });
  return json({ invitation: aApi(g), ...(await entregar(srv, req, g, token)) });
}

export async function invitacionRegenerarCodigo(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await exigirGestionar(req, srv);
  await caducarVencidas(srv);
  const f = await cargar(srv, p.id ?? "");
  if (f.estado !== "pending") throw new ErrorHttp(409, "invalid_state");
  const codigo = generarCodigo();
  // New code: the previous stops working and failed attempts start from zero.
  const [g] = await srv.bd
    .update(invitaciones)
    .set({ codigoHmac: hmacCodigo(srv.claveSello, f.id, codigo), intentos: 0 })
    .where(and(eq(invitaciones.id, f.id), eq(invitaciones.estado, "pending")))
    .returning();
  if (!g) throw new ErrorHttp(409, "invalid_state");
  await anotar(srv.bd, {
    actor: a.idUsuario,
    accion: "invitacion.regenerar_codigo",
    referencia: f.id,
    ip: ipDe(req),
  });
  return json({ invitation: aApi(g), code: codigo });
}

export async function invitacionRevocar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await exigirGestionar(req, srv);
  const f = await cargar(srv, p.id ?? "");
  // Revoking one already used would make no sense (the account exists); neither would an expired or revoked one. Pending only.
  const [g] = await srv.bd
    .update(invitaciones)
    .set({ estado: "revoked" })
    .where(and(eq(invitaciones.id, f.id), eq(invitaciones.estado, "pending")))
    .returning();
  if (!g) throw new ErrorHttp(409, "invalid_state");
  await anotar(srv.bd, {
    actor: a.idUsuario,
    accion: "invitacion.revocar",
    referencia: f.id,
    ip: ipDe(req),
  });
  return json({ invitation: aApi(g) });
}

/**
 * `DELETE /admin/invitations/:id/permanent` → `204`. Deletes the row of an invitation that is no longer useful (revoked,
 * expired, blocked or USED) to clean the screen. A used one can be deleted because nothing depends on it:
 * the created account does not point to the invitation (`usada_por` is plain text) and moderation uses its own fingerprint in
 * `medidas_cuenta`. A pending one cannot be deleted (revoke it first: it would still allow signing up). A
 * revoked one is not "reactivated": if needed, a new one is created. The deletion is recorded in the audit trail with the id,
 * never with the email.
 */
export async function invitacionBorrar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await exigirGestionar(req, srv);
  await caducarVencidas(srv);
  const f = await cargar(srv, p.id ?? "");
  // The state is checked again in the DELETE itself: if another request changed it in between, nothing is deleted.
  const borradas = await srv.bd
    .delete(invitaciones)
    .where(and(eq(invitaciones.id, f.id), inArray(invitaciones.estado, ESTADOS_BORRABLES)))
    .returning({ id: invitaciones.id });
  if (borradas.length === 0) throw new ErrorHttp(409, "invalid_state");
  await anotar(srv.bd, {
    actor: a.idUsuario,
    accion: "invitacion.borrar",
    referencia: f.id,
    ip: ipDe(req),
  });
  return sinContenido();
}
