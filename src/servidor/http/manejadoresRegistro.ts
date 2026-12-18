/**
 * Sign-up by invitation:
 *   - `POST /auth/invitation/validate`  `{ token }` → `{ email }`: to show the form with the email fixed.
 *   - `POST /auth/register`             creates the account if EVERYTHING fits (token + code + email + age + terms).
 *
 * Rules enforced here:
 *  - ALL OR NOTHING: the token and the code are checked and the invitation is consumed in the SAME transaction that creates the
 *    account. If anything fails, nothing is left half-done.
 *  - NO ENUMERATION: unknown, expired, used or revoked token, email that does not match, email already registered or
 *    blocked and beta cap give the SAME neutral error `invalid_invitation`. Only a wrong code adds
 *    `attempts_left` (to warn), and on the 5th time the invitation is BLOCKED (`invitation_locked`).
 *  - MINORS: whoever declares being under 18 receives `underage` and NOTHING is stored (no account, no record, no attempt).
 *  - Failures count against the IP (same limiter as sign-in).
 *  - The account is born with the email UNVERIFIED and with role `user`; a delegate's permissions take effect when
 *    2FA is activated.
 */
import { randomUUID } from "node:crypto";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { concederPermisos, esPermisoAdmin } from "../admin/permisos";
import { anotar } from "../auditoria";
import { hashContrasena } from "../auth/contrasenas";
import { buscarVinculo } from "../auth/social/cuentas";
import { abrir, type PruebaIdentidad } from "../auth/social/estado";
import { LONGITUD_MINIMA_CONTRASENA } from "../auth/auth";
import {
  account,
  ajustesUsuario,
  correosBloqueados,
  cuentasVinculadas,
  declaracionesEdad,
  invitaciones,
  user,
} from "../bd/esquema";
import { NombreCompleto, NombreUsuario } from "./manejadoresPerfil";
import { VERSION_TERMINOS } from "@/contenido/declaracionConfianza";
import { edadCumplida, EDAD_MINIMA, fechaNacimientoValida } from "../invitaciones/edad";
import { hashToken, hmacCodigo, huellasIguales } from "../invitaciones/credenciales";
import { comprobarEvasion } from "../moderacion/evasion";
import { huellaCorreo, normalizarCorreo } from "../moderacion/huellaCorreo";
import { demasiadasPeticiones, ErrorHttp, validacion } from "./errores";
import { idiomaDe, ipDe, json, leerJson, type Servidor } from "./contexto";
import { MAX_USUARIOS_ACTIVOS } from "./manejadoresInvitaciones";
import { emitirVerificacion } from "./manejadoresVerificacionCorreo";
import { leerCookie } from "./csrf";
import { COOKIE_PRUEBA } from "./manejadoresSocial";

/** Code failures before blocking the invitation. */
export const MAX_INTENTOS_CODIGO = 5;
/** Version of the current privacy policy (a draft until the legal review, like the terms). */
export const VERSION_PRIVACIDAD = VERSION_TERMINOS;

/**
 * The limiter has two counters: per ACCOUNT (progressive block every 5 failures) and per IP (20 failures in 15 min).
 * Only the IP one matters here (the invitation already blocks itself at 5 code failures), so it is given a
 * fictitious, unique "account": nothing ever accumulates on it.
 */
const sinCuenta = () => `sin-cuenta:${randomUUID()}`;

const invalida = () => new ErrorHttp(422, "invalid_invitation");

const Token = z.string().min(20).max(100);

/** `POST /auth/invitation/validate`: is this link valid? Answers the fixed email, or the neutral error. */
export async function invitacionValidar(req: Request, srv: Servidor): Promise<Response> {
  const { token } = await leerJson(req, z.object({ token: Token }).strict());
  const ip = ipDe(req);
  const espera = srv.limitador.bloqueo(ip, sinCuenta());
  if (espera !== null) throw demasiadasPeticiones(espera);

  const [f] = await srv.bd
    .select({
      email: invitaciones.email,
      estado: invitaciones.estado,
      caducaEn: invitaciones.caducaEn,
    })
    .from(invitaciones)
    .where(eq(invitaciones.tokenHash, hashToken(token)));
  // Blocked, expired, used or revoked: exactly the same as if it did not exist.
  if (!f || f.estado !== "pending" || f.caducaEn.getTime() <= Date.now() || !f.email) {
    srv.limitador.registrarFallo(ip, sinCuenta());
    throw invalida();
  }
  return json({ email: f.email });
}

const Registro = z
  .object({
    invitation_token: Token,
    invitation_code: z.string().min(4).max(40),
    email: z.string().trim().min(3).max(254).email(),
    password: z.string().min(LONGITUD_MINIMA_CONTRASENA).max(128),
    birth_date: z.string(),
    age_declaration: z.literal(true),
    terms_accepted: z.literal(true),
    /** User name (visible). If it does not arrive, the local part of the email. */
    username: NombreUsuario.optional(),
    /** Real full name, only for moderation: mandatory. */
    full_name: NombreCompleto,
    /** Signed declaration: the email and full name are true and their own. */
    identity_declaration: z.literal(true),
  })
  .strict();

type Resultado =
  | { tipo: "ok"; idUsuario: string }
  | { tipo: "invalida" }
  | { tipo: "codigo_erroneo"; intentosRestantes: number }
  | { tipo: "bloqueada" };

export async function registrar(req: Request, srv: Servidor): Promise<Response> {
  const c = await leerJson(req, Registro);
  const ip = ipDe(req);
  const espera = srv.limitador.bloqueo(ip, sinCuenta());
  if (espera !== null) throw demasiadasPeticiones(espera);

  // 1. Age. It comes first and does not touch the database: nothing is stored about a minor.
  const hoy = new Date();
  const nacimiento = fechaNacimientoValida(c.birth_date, hoy);
  if (!nacimiento) throw validacion([{ field: "birth_date", code: "invalid_date" }]);
  if (edadCumplida(nacimiento, hoy) < EDAD_MINIMA) throw new ErrorHttp(422, "underage");

  const correo = normalizarCorreo(c.email);
  const huella = huellaCorreo(srv.claveSello, correo);

  // Sign-up "with Google/Microsoft/GitHub": the signed cookie left by the provider's return proves that
  // this person controls that email. It only counts if the form's email is THE SAME one the provider proved; if not,
  // it registers as usual (without linking). The invitation, the code, the age and the terms are required just the same.
  const prueba = abrir<PruebaIdentidad>(
    srv.claveSello,
    "identidad",
    leerCookie(req.headers.get("cookie"), COOKIE_PRUEBA),
  );
  const social =
    prueba && prueba.correo !== null && normalizarCorreo(prueba.correo) === correo ? prueba : null;

  // 2. All or nothing: the invitation is locked (FOR UPDATE), checked and consumed together with the creation of the account.
  const resultado = await srv.bd.transaction(async (tx): Promise<Resultado> => {
    const [f] = await tx
      .select()
      .from(invitaciones)
      .where(eq(invitaciones.tokenHash, hashToken(c.invitation_token)))
      .for("update");
    if (!f) return { tipo: "invalida" };
    if (f.estado === "locked") return { tipo: "bloqueada" };
    if (f.estado !== "pending") return { tipo: "invalida" };
    if (f.caducaEn.getTime() <= Date.now()) {
      await tx.update(invitaciones).set({ estado: "expired" }).where(eq(invitaciones.id, f.id));
      return { tipo: "invalida" };
    }
    // The email is fixed by the invitation: another email does not work (and does not spend code attempts).
    if (f.email === null || normalizarCorreo(f.email) !== correo) return { tipo: "invalida" };

    // The code, in constant time. A failure spends an attempt; the 5th blocks the invitation.
    if (!huellasIguales(f.codigoHmac, hmacCodigo(srv.claveSello, f.id, c.invitation_code))) {
      const intentos = f.intentos + 1;
      const bloquea = intentos >= MAX_INTENTOS_CODIGO;
      await tx
        .update(invitaciones)
        .set({ intentos, ...(bloquea ? { estado: "locked" } : {}) })
        .where(eq(invitaciones.id, f.id));
      await anotar(tx as unknown as typeof srv.bd, {
        actor: "desconocido",
        accion: bloquea ? "invitacion.bloqueada" : "invitacion.codigo_fallido",
        referencia: f.id,
        ip,
      });
      return bloquea
        ? { tipo: "bloqueada" }
        : { tipo: "codigo_erroneo", intentosRestantes: MAX_INTENTOS_CODIGO - intentos };
    }

    // Correct code. Even so, an email that already has an account, is blocked, or if the beta is full, is not registered.
    const [yaCuenta] = await tx.select({ id: user.id }).from(user).where(eq(user.email, correo));
    if (yaCuenta) return { tipo: "invalida" };
    const [bloqueado] = await tx
      .select({ h: correosBloqueados.huella })
      .from(correosBloqueados)
      .where(eq(correosBloqueados.huella, huella));
    if (bloqueado) return { tipo: "invalida" };
    const [activos] = await tx.select({ n: count() }).from(user).where(eq(user.estado, "active"));
    if ((activos?.n ?? 0) >= MAX_USUARIOS_ACTIVOS) return { tipo: "invalida" };

    // That provider account is already on another JHesclusa account: neutral response, like the other rejections.
    if (social && (await buscarVinculo(tx as unknown as typeof srv.bd, social.p, social.id)))
      return { tipo: "invalida" };

    // New account: role `user`, email UNVERIFIED (verified if the provider guarantees it), password with argon2id. We create it ourselves (not the
    // library) so the whole operation is ONE transaction.
    const idUsuario = randomUUID();
    const clave = await hashContrasena(c.password);
    await tx.insert(user).values({
      id: idUsuario,
      name: c.username ?? correo.split("@")[0]!.slice(0, 60),
      nombreCompleto: c.full_name,
      nombreDeclaradoEn: new Date(),
      email: correo,
      emailVerified: social?.verificado === true,
    });
    if (social) {
      await tx.insert(cuentasVinculadas).values({
        userId: idUsuario,
        proveedor: social.p,
        idExterno: social.id,
        correoProveedor: social.correo,
        correoVerificado: social.verificado,
      });
    }
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: idUsuario,
      providerId: "credential",
      userId: idUsuario,
      password: clave,
    });
    await tx.insert(ajustesUsuario).values({ userId: idUsuario }).onConflictDoNothing();
    await tx.insert(declaracionesEdad).values({
      cuenta: idUsuario,
      fechaNacimiento: c.birth_date,
      versionTerminos: VERSION_TERMINOS,
      versionPrivacidad: VERSION_PRIVACIDAD,
    });
    await tx
      .update(invitaciones)
      .set({ estado: "used", usadaPor: idUsuario, usadaEn: new Date() })
      .where(and(eq(invitaciones.id, f.id), eq(invitaciones.estado, "pending")));
    // ADMINISTRATOR invitation: the grant is created now, but it CANNOT be used until the person activates
    // 2FA (`exigirPermiso` checks it on every request): so it "takes effect on activating 2FA" without hooking
    // anything into the sign-in library. If the expiry has already passed, it is not created.
    const permisosInv = f.permisosAdmin.filter(esPermisoAdmin);
    if (
      f.rol === "admin" &&
      permisosInv.length > 0 &&
      (f.adminCaducaEn === null || f.adminCaducaEn.getTime() > Date.now())
    ) {
      await concederPermisos(tx as unknown as typeof srv.bd, {
        userId: idUsuario,
        permisos: permisosInv,
        por: f.creadaPor,
        caducaEn: f.adminCaducaEn,
        nota: "invitación",
      });
      await anotar(tx as unknown as typeof srv.bd, {
        actor: f.creadaPor,
        propietario: idUsuario,
        accion: "admin.conceder",
        referencia: f.id,
        detalles: {
          permisos: permisosInv,
          caduca: f.adminCaducaEn?.toISOString() ?? null,
          origen: "invitacion",
        },
        ip,
      });
    }
    await anotar(tx as unknown as typeof srv.bd, {
      actor: idUsuario,
      propietario: idUsuario,
      accion: "cuenta.registrar",
      referencia: f.id,
      ip,
    });
    return { tipo: "ok", idUsuario };
  });

  if (resultado.tipo === "ok") {
    // Best effort: without an email provider it is not delivered, and the person can ask again with a session.
    // Signal (never a block) if it comes from the IP or network of a penalised account.
    await comprobarEvasion(srv.bd, srv.claveSello, resultado.idUsuario, ip, "register");
    // If the provider already guaranteed the email, there is no need to send the verification link.
    if (social?.verificado !== true)
      await emitirVerificacion(srv, resultado.idUsuario, correo, idiomaDe(req));
    const h = new Headers();
    // The provider's proof is spent: it does not serve for a second sign-up.
    if (social)
      h.append(
        "set-cookie",
        `${COOKIE_PRUEBA}=; Path=/api/v1/auth; Max-Age=0; HttpOnly; SameSite=Lax`,
      );
    return json({ registered: true }, 201, h);
  }
  srv.limitador.registrarFallo(ip, sinCuenta());
  if (resultado.tipo === "bloqueada") throw new ErrorHttp(422, "invitation_locked");
  if (resultado.tipo === "codigo_erroneo")
    throw new ErrorHttp(422, "invalid_invitation", { attemptsLeft: resultado.intentosRestantes });
  throw invalida();
}
