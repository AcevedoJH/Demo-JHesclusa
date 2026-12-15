/**
 * Registro por invitación (BE-12 a3, doc 23 §2.2):
 *   - `POST /auth/invitation/validate`  `{ token }` → `{ email }`: para enseñar el formulario con el correo fijado.
 *   - `POST /auth/register`             crea la cuenta si TODO cuadra (token + código + correo + edad + términos).
 *
 * Reglas que se cumplen aquí:
 *  - TODO O NADA: el token y el código se comprueban y la invitación se consume en la MISMA transacción que crea la
 *    cuenta. Si algo falla, no queda nada a medias.
 *  - SIN ENUMERAR: token desconocido, caducado, usado, revocado, correo que no coincide, correo ya registrado o
 *    bloqueado y tope de la beta dan el MISMO error neutro `invalid_invitation`. Solo el código erróneo añade
 *    `attempts_left` (para avisar), y la 5.ª vez la invitación se BLOQUEA (`invitation_locked`).
 *  - MENORES: quien declara ser menor de 18 recibe `underage` y NO se guarda nada (ni cuenta ni constancia ni intento).
 *  - Los fallos cuentan contra la IP (mismo limitador que el acceso).
 *  - La cuenta nace con el correo SIN verificar y con rol `user`; los permisos de un delegado entran en vigor al
 *    activar el 2FA (a4).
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

/** Fallos de código antes de bloquear la invitación (doc 23, I3). */
export const MAX_INTENTOS_CODIGO = 5;
/** Versión de la política de privacidad vigente (borrador hasta la revisión legal, como los términos). */
export const VERSION_PRIVACIDAD = VERSION_TERMINOS;

/**
 * El limitador tiene dos contadores: por CUENTA (bloqueo progresivo cada 5 fallos) y por IP (20 fallos en 15 min).
 * Aquí solo interesa el de IP (la invitación ya se bloquea sola a los 5 fallos de código), así que se le pasa una
 * «cuenta» ficticia y única: nunca se acumula sobre ella.
 */
const sinCuenta = () => `sin-cuenta:${randomUUID()}`;

const invalida = () => new ErrorHttp(422, "invalid_invitation");

const Token = z.string().min(20).max(100);

/** `POST /auth/invitation/validate`: ¿vale este enlace? Responde el correo fijado, o el error neutro. */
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
  // Bloqueada, caducada, usada o revocada: exactamente lo mismo que si no existiera.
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
    /** Nombre de usuario (visible). Si no llega, la parte local del correo. */
    username: NombreUsuario.optional(),
    /** Nombre completo real, solo para moderación (doc 10): obligatorio. */
    full_name: NombreCompleto,
    /** Declaración firmada: el correo y el nombre completo son verdaderos y propios. */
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

  // 1. Edad. Es lo primero y no toca la base de datos: a un menor no se le guarda NADA.
  const hoy = new Date();
  const nacimiento = fechaNacimientoValida(c.birth_date, hoy);
  if (!nacimiento) throw validacion([{ field: "birth_date", code: "invalid_date" }]);
  if (edadCumplida(nacimiento, hoy) < EDAD_MINIMA) throw new ErrorHttp(422, "underage");

  const correo = normalizarCorreo(c.email);
  const huella = huellaCorreo(srv.claveSello, correo);

  // Registro «con Google/Microsoft/GitHub» (BE-15): la cookie firmada que dejó el retorno del proveedor demuestra que
  // esa persona controla ese correo. Solo cuenta si el correo del formulario es EL MISMO que probó el proveedor; si no,
  // se registra como siempre (sin vincular). La invitación, el código, la edad y los términos se exigen igual.
  const prueba = abrir<PruebaIdentidad>(
    srv.claveSello,
    "identidad",
    leerCookie(req.headers.get("cookie"), COOKIE_PRUEBA),
  );
  const social =
    prueba && prueba.correo !== null && normalizarCorreo(prueba.correo) === correo ? prueba : null;

  // 2. Todo o nada: la invitación se bloquea (FOR UPDATE), se comprueba y se consume junto a la creación de la cuenta.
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
    // El correo está fijado por la invitación: otro correo no sirve (y no gasta intentos de código).
    if (f.email === null || normalizarCorreo(f.email) !== correo) return { tipo: "invalida" };

    // El código, en tiempo constante. Un fallo gasta un intento; el 5.º bloquea la invitación.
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

    // Código correcto. Aún así, no se registra un correo que ya tiene cuenta, está bloqueado o si se llenó la beta.
    const [yaCuenta] = await tx.select({ id: user.id }).from(user).where(eq(user.email, correo));
    if (yaCuenta) return { tipo: "invalida" };
    const [bloqueado] = await tx
      .select({ h: correosBloqueados.huella })
      .from(correosBloqueados)
      .where(eq(correosBloqueados.huella, huella));
    if (bloqueado) return { tipo: "invalida" };
    const [activos] = await tx.select({ n: count() }).from(user).where(eq(user.estado, "active"));
    if ((activos?.n ?? 0) >= MAX_USUARIOS_ACTIVOS) return { tipo: "invalida" };

    // Esa cuenta del proveedor ya está en otra cuenta de JHesclusa: respuesta neutra, como los demás rechazos.
    if (social && (await buscarVinculo(tx as unknown as typeof srv.bd, social.p, social.id)))
      return { tipo: "invalida" };

    // Cuenta nueva: rol `user`, correo SIN verificar (a4; verificado si lo garantiza el proveedor), contraseña con argon2id. La creamos nosotros (no la
    // librería) para que toda la operación sea UNA transacción.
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
    // Invitación de ADMINISTRADOR (BE-13): la concesión se crea ya, pero NO se puede usar hasta que la persona active
    // el 2FA (`exigirPermiso` lo comprueba en cada petición): así «entra en vigor al activar el 2FA» sin enganchar
    // nada en la librería de acceso. Si la caducidad ya pasó, no se crea.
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
    // Mejor esfuerzo: sin proveedor de correo no se entrega, y la persona puede pedirlo de nuevo con sesión.
    // Señal (nunca bloqueo) si viene de la IP o la red de una cuenta penalizada.
    await comprobarEvasion(srv.bd, srv.claveSello, resultado.idUsuario, ip, "register");
    // Si el proveedor ya garantizó el correo, no hace falta mandar el enlace de verificación.
    if (social?.verificado !== true)
      await emitirVerificacion(srv, resultado.idUsuario, correo, idiomaDe(req));
    const h = new Headers();
    // La prueba del proveedor se gasta: no sirve para un segundo registro.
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
