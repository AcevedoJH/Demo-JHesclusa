/**
 * Recuperación de contraseña por correo (BE-14, doc 20 §3.3):
 *   - `POST /auth/password/forgot {email}`        público: pide el enlace. Respuesta SIEMPRE igual (`202`), exista o no la cuenta.
 *   - `POST /auth/password/reset {token, new_password}`  público: consume el enlace y fija la contraseña nueva.
 *
 * Garantías:
 *   - El enlace va al correo que la persona escribe (el de acceso o su correo de recuperación ya confirmado) y una COPIA
 *     al otro de los dos, si existe. Que escriba el mismo con el que entra es cosa suya, sin avisos (2026-12-11).
 *   - Enlace de un solo uso, 30 minutos, guardado solo como hash SHA-256 (tabla `verification`, `identifier` =
 *     `recuperar-clave:<idCuenta>`). Pedir otro invalida el anterior.
 *   - NO se puede averiguar si un correo tiene cuenta: misma respuesta y mismo tiempo (el trabajo real —base de datos y
 *     correo— se hace «en segundo plano», después de contestar). Además hay un límite de 3 peticiones por hora y por IP y
 *     una espera de 5 minutos entre enlaces de la misma cuenta.
 *   - Solo cuentas con contraseña propia y no bloqueadas. Una cuenta suspendida SÍ puede recuperar su contraseña (puede
 *     entrar con sesión limitada para ver su estado y apelar).
 *   - Al cambiarla se CIERRAN TODAS las sesiones (salvo que la persona marque «mantener abiertas mis sesiones») y se AVISA por correo. El 2FA NO se salta: con él activado, entrar con la
 *     contraseña nueva sigue pidiendo el código.
 *   - Un token desconocido, caducado o ya gastado da el mismo `invalid_token`; los fallos cuentan contra la IP (mismo
 *     límite progresivo que el acceso).
 */
import { randomUUID } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { LONGITUD_MINIMA_CONTRASENA } from "../auth/auth";
import { hashContrasena } from "../auth/contrasenas";
import { account, session, user, verification } from "../bd/esquema";
import { mensajeClaveCambiada, mensajeRecuperacion } from "../correo/mensajeRecuperacion";
import { generarToken, hashToken } from "../invitaciones/credenciales";
import { demasiadasPeticiones, ErrorHttp } from "./errores";
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";
import {
  idiomaDe,
  idiomaParaCorreo,
  ipDe,
  json,
  leerJson,
  sinContenido,
  type Servidor,
} from "./contexto";

const PREFIJO = "recuperar-clave:";
export const VALIDEZ_RECUPERACION_MS = 30 * 60_000;
export const ESPERA_RECUPERACION_MS = 5 * 60_000;

/** Trabajos en segundo plano en curso (las pruebas esperan a que terminen con `esperarRecuperaciones`). */
const pendientes = new Set<Promise<void>>();
export async function esperarRecuperaciones(): Promise<void> {
  while (pendientes.size > 0) await Promise.allSettled([...pendientes]);
}
function enSegundoPlano(trabajo: () => Promise<void>): void {
  const p = trabajo()
    .catch(() => undefined) // un fallo aquí nunca debe llegar a quien pidió el enlace
    .finally(() => pendientes.delete(p));
  pendientes.add(p);
}

async function emitirRecuperacion(srv: Servidor, correo: string, idioma: "es" | "en") {
  // La cuenta se identifica por el correo de acceso o, si no hay ninguna con él, por un correo de recuperación YA
  // CONFIRMADO (solo si apunta a UNA sola cuenta: con dos coincidencias no se adivina cuál es).
  let [u] = await srv.bd.select().from(user).where(eq(user.email, correo));
  if (!u) {
    const porRecuperacion = await srv.bd
      .select()
      .from(user)
      .where(and(eq(user.correoRecuperacion, correo), eq(user.correoRecuperacionVerificado, true)))
      .limit(2);
    if (porRecuperacion.length === 1) u = porRecuperacion[0];
  }
  if (!u || u.estado === "blocked") return;
  const [cred] = await srv.bd
    .select()
    .from(account)
    .where(and(eq(account.userId, u.id), eq(account.providerId, "credential")));
  if (!cred?.password) return;
  const [previo] = await srv.bd
    .select()
    .from(verification)
    .where(eq(verification.identifier, PREFIJO + u.id));
  if (previo && previo.createdAt.getTime() + ESPERA_RECUPERACION_MS > Date.now()) return;

  const token = generarToken();
  const caduca = new Date(Date.now() + VALIDEZ_RECUPERACION_MS);
  await srv.bd.transaction(async (tx) => {
    await tx.delete(verification).where(eq(verification.identifier, PREFIJO + u.id));
    await tx.insert(verification).values({
      id: randomUUID(),
      identifier: PREFIJO + u.id,
      value: hashToken(token),
      expiresAt: caduca,
    });
  });
  // El enlace va al correo que la persona ha escrito; si tiene correo de recuperación confirmado, una COPIA va al otro
  // de los dos (así, si alguien lo pide con el de acceso, la persona se entera en el de recuperación y al revés).
  const enlace = `${srv.origenPanel}/reset-password?t=${token}`;
  const otro =
    correo === u.email.toLowerCase()
      ? u.correoRecuperacionVerificado
        ? u.correoRecuperacion
        : null
      : u.email;
  const destinos = [...new Set([correo, ...(otro ? [otro.toLowerCase()] : [])])];
  const idiomaFinal = await idiomaNotificaciones(srv.bd, u.id, idioma);
  for (const para of destinos) {
    try {
      await srv.correo.enviar(
        mensajeRecuperacion(para, enlace, caduca, idiomaFinal, srv.origenPanel),
      );
    } catch {
      // Un fallo en un buzón no impide el envío al otro.
    }
  }
}

const Solicitud = z.object({ email: z.string().trim().min(3).max(254) }).strict();

export async function recuperarSolicitar(req: Request, srv: Servidor): Promise<Response> {
  const { email } = await leerJson(req, Solicitud);
  const ip = ipDe(req);
  const esperaIp = srv.limiteRecuperacion.espera(ip);
  if (esperaIp !== null) throw demasiadasPeticiones(esperaIp);
  srv.limiteRecuperacion.anotar(ip);
  const correo = email.toLowerCase();
  const idioma = idiomaDe(req);
  enSegundoPlano(() => emitirRecuperacion(srv, correo, idioma));
  return json({ accepted: true }, 202);
}

const Cambio = z
  .object({
    token: z.string().min(20).max(100),
    new_password: z.string().min(LONGITUD_MINIMA_CONTRASENA).max(128),
    /** Por defecto `false`: se cierran todas las sesiones. Con `true` (casilla «Mantener abiertas mis sesiones») no. */
    keep_sessions: z.boolean().default(false),
  })
  .strict();

export async function recuperarCambiar(req: Request, srv: Servidor): Promise<Response> {
  const { token, new_password, keep_sessions } = await leerJson(req, Cambio);
  const ip = ipDe(req);
  const clave = `sin-cuenta:${randomUUID()}`;
  const espera = srv.limitador.bloqueo(ip, clave);
  if (espera !== null) throw demasiadasPeticiones(espera);

  const [f] = await srv.bd
    .select()
    .from(verification)
    .where(
      and(eq(verification.value, hashToken(token)), like(verification.identifier, `${PREFIJO}%`)),
    );
  const idUsuario = f?.identifier.slice(PREFIJO.length);
  const [u] = idUsuario ? await srv.bd.select().from(user).where(eq(user.id, idUsuario)) : [];
  if (!f || !u || f.expiresAt.getTime() <= Date.now() || u.estado === "blocked") {
    if (f) await srv.bd.delete(verification).where(eq(verification.id, f.id));
    srv.limitador.registrarFallo(ip, clave);
    throw new ErrorHttp(422, "invalid_token");
  }

  const hash = await hashContrasena(new_password);
  await srv.bd.transaction(async (tx) => {
    const filas = await tx
      .update(account)
      .set({ password: hash })
      .where(and(eq(account.userId, u.id), eq(account.providerId, "credential")))
      .returning({ id: account.id });
    if (filas.length === 0) throw new ErrorHttp(422, "invalid_token");
    if (!keep_sessions) await tx.delete(session).where(eq(session.userId, u.id));
    await tx.delete(verification).where(eq(verification.identifier, PREFIJO + u.id));
  });
  await anotar(srv.bd, {
    actor: u.id,
    propietario: u.id,
    accion: keep_sessions ? "password.recuperar_conservando_sesiones" : "password.recuperar",
    ip,
  });
  try {
    await srv.correo.enviar(
      mensajeClaveCambiada(
        u.email,
        new Date(),
        await idiomaParaCorreo(srv, req, u.id),
        srv.origenPanel,
        !keep_sessions,
      ),
    );
  } catch {
    // El aviso es un extra: si falla, la contraseña ya está cambiada.
  }
  return sinContenido();
}
