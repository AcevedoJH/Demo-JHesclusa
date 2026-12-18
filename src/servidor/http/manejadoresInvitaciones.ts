/**
 * Invitaciones de la beta cerrada, vistas por el TITULAR (BE-12 a2, doc 23):
 *   - `GET    /admin/invitations`                      lista con el estado, y los usuarios activos (tope de la beta).
 *   - `POST   /admin/invitations`                      crea: genera enlace + código, intenta enviar el correo y
 *                                                      devuelve el CÓDIGO UNA SOLA VEZ.
 *   - `POST   /admin/invitations/:id/resend`           reenvía el enlace (máx. 3 reenvíos, espera de 10 min).
 *   - `POST   /admin/invitations/:id/regenerate-code`  código nuevo (el anterior deja de valer), una sola vez.
 *   - `DELETE /admin/invitations/:id`                  revoca.
 *   - `DELETE /admin/invitations/:id/permanent`        borra del todo una revocada o caducada (limpiar la lista).
 *
 * El titular y los delegados con el permiso `invitations` vigente (BE-13; invitar a un ADMINISTRADOR, solo el titular). Del token y del código solo se
 * guardan sus huellas. Mientras el panel no tenga proveedor de correo (BE-17), si el mensaje no se pudo entregar la
 * respuesta lleva además `link` (UNA vez) para que el titular lo haga llegar por otro canal.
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

/** Topes de la beta (doc 23 §2.5). */
export const MAX_USUARIOS_ACTIVOS = 20;
export const MAX_INVITACIONES_PENDIENTES = 10;
/** Un enlace se envía una vez al crear y se puede REenviar hasta 3 veces, con 10 minutos entre envíos. */
export const MAX_REENVIOS = 3;
export const ESPERA_REENVIO_MS = 10 * 60_000;
const DIA_MS = 86_400_000;

/**
 * Titular o delegado con permiso vigente (BE-13). Dos niveles (18/12/2026): `invitations_send` = ver la lista, crear
 * (SOLO invitaciones de usuario normal) y reenviar; `invitations_manage` = además regenerar el código, revocar y borrar.
 */
const exigirEnviar = (req: Request, srv: Servidor) =>
  exigirPermiso(req, srv, "invitations_send", "invitations_manage");
const exigirGestionar = (req: Request, srv: Servidor) =>
  exigirPermiso(req, srv, "invitations_manage");

type Fila = typeof invitaciones.$inferSelect;

/** Lo que ve el navegador: nunca el token ni el código (ni sus huellas). */
const aApi = (f: Fila) => ({
  id: f.id,
  email: f.email ?? "",
  note: f.nota ?? "",
  status: f.estado,
  expires_on: f.caducaEn.toISOString().slice(0, 10),
  sends: f.envios,
  role: f.rol,
  permissions: f.permisosAdmin,
  // Momento exacto (ISO, con hora) en que caducan los permisos del administrador invitado; `null` = no caducan.
  role_expires_at: f.adminCaducaEn ? f.adminCaducaEn.toISOString() : null,
});

/** Instante ISO con zona (`2026-12-18T15:30:00.000Z`): la hora local la convierte el navegador. */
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

/** Marca como caducadas las pendientes cuyo plazo pasó (se hace al listar y antes de actuar: no hace falta un cron). */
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
  // Un id que no es un UUID no puede existir: 404 sin llegar a la base de datos.
  if (!z.string().uuid().safeParse(id).success) throw noEncontrado();
  const [f] = await srv.bd.select().from(invitaciones).where(eq(invitaciones.id, id));
  if (!f) throw noEncontrado();
  return f;
}

/** Enlace de registro. El token va en la URL solo aquí y en el correo; `GET /register` lo retira de la barra. */
/** Estados en los que la invitación ya no puede usarse y, por tanto, se puede borrar del todo. */
const ESTADOS_BORRABLES = ["revoked", "expired", "locked", "used"];

const enlaceDe = (srv: Servidor, token: string) => `${srv.origenPanel}/register?i=${token}`;

/** Intenta enviar el correo con el enlace; si no hay proveedor devuelve el enlace para entregarlo a mano. */
async function entregar(srv: Servidor, req: Request, f: Fila, token: string) {
  const enlace = enlaceDe(srv, token);
  let entregado = false;
  try {
    // El nombre de quien creó la invitación va en el correo («Javier te ha invitado…»). Si esa cuenta ya no existe,
    // el correo sale con la redacción neutra.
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
    entregado = false; // un fallo del proveedor no debe perder la invitación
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
  // Nadie se asciende solo (doc 20 §3.10, regla 3): invitar a un ADMINISTRADOR es cosa del titular.
  if (c.role === "admin" && a.rol !== "owner") throw new ErrorHttp(403, "forbidden");
  const nota = c.note.trim();
  // Un delegado necesita al menos un permiso y una fecha de caducidad futura (o ninguna).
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

  // Topes de la beta.
  const [pendientes] = await srv.bd
    .select({ n: count() })
    .from(invitaciones)
    .where(eq(invitaciones.estado, "pending"));
  if ((pendientes?.n ?? 0) >= MAX_INVITACIONES_PENDIENTES)
    throw new ErrorHttp(409, "limit_reached", { limit: "pending_invitations" });
  if ((await activos(srv)) >= MAX_USUARIOS_ACTIVOS)
    throw new ErrorHttp(409, "limit_reached", { limit: "active_users" });

  // El titular sí puede saber por qué no: correo ya registrado, bloqueado, o con una invitación viva.
  const [yaCuenta] = await srv.bd.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (yaCuenta) throw new ErrorHttp(409, "already_registered");
  const [bloqueado] = await srv.bd
    .select({ categoria: correosBloqueados.categoria, desde: correosBloqueados.creadoEn })
    .from(correosBloqueados)
    .where(eq(correosBloqueados.huella, huella));
  // Detección del bloqueo (BE-16 bis): SOLO el titular recibe la categoría y la fecha, que es lo que hace aparecer en
  // su pantalla el botón «Levantar el bloqueo y volver a invitar». Un delegado ve el «no se puede invitar» de siempre.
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
  // Auditoría: solo metadatos (nunca el correo, el token ni el código).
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

  // El token no se puede recuperar (solo se guarda su hash): para reenviar se emite UNO NUEVO y el anterior deja de valer.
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
  if (!g) throw new ErrorHttp(409, "invalid_state"); // otra petición se adelantó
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
  // Código nuevo: el anterior deja de valer y los intentos fallidos empiezan de cero.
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
  // Revocar una ya usada no tendría sentido (la cuenta existe); una caducada o revocada, tampoco. Solo pendientes.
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
 * `DELETE /admin/invitations/:id/permanent` → `204`. Borra la fila de una invitación que ya no sirve (revocada,
 * caducada, bloqueada o USADA) para limpiar la pantalla. Una usada se puede borrar porque nada depende de ella:
 * la cuenta creada no apunta a la invitación (`usada_por` es solo texto) y la moderación usa su propia huella en
 * `medidas_cuenta`. No se puede borrar una pendiente (primero se revoca: aún permitiría registrarse). Una
 * revocada no se «reactiva»: si hace falta, se crea una nueva. El borrado queda en la auditoría con el id,
 * nunca con el correo.
 */
export async function invitacionBorrar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await exigirGestionar(req, srv);
  await caducarVencidas(srv);
  const f = await cargar(srv, p.id ?? "");
  // El estado se vuelve a comprobar en el propio DELETE: si otra petición la cambió entre medias, no se borra.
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
