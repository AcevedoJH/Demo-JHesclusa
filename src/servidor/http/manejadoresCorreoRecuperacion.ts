/**
 * Correo de recuperación OPCIONAL (decisión del titular, 2026-12-11; doc 20 §3.3):
 *   - `PUT /me/recovery-email {email, password}`      con sesión y contraseña: lo guarda y manda un enlace de
 *                                                      confirmación a ESE correo. Hasta confirmarlo no se usa.
 *   - `POST /auth/recovery-email/confirm {token}`     público: lo confirma desde el propio correo.
 *   - `DELETE /me/recovery-email {password}`          con sesión y contraseña: lo quita.
 *
 * Reglas:
 *   - Puede ser IGUAL al de acceso (muchas personas solo tienen uno): es su responsabilidad y no se le avisa de nada.
 *     Si coincide con el de acceso y este ya está verificado, queda confirmado al instante (ya se demostró).
 *   - Reautenticación con la contraseña (mismo límite de fallos progresivo) y 1 petición cada 5 minutos.
 *   - Enlace de un solo uso, 24 h, guardado solo como SHA-256 (tabla `verification`, `identifier` =
 *     `confirmar-recuperacion:<idCuenta>`). Token malo, caducado o gastado: el mismo `invalid_token`.
 *   - Al confirmarlo o quitarlo se AVISA al correo de acceso (por si lo hizo otra persona con la sesión abierta).
 */
import { randomUUID } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { user, verification } from "../bd/esquema";
import {
  mensajeConfirmarCorreoRecuperacion,
  mensajeCorreoRecuperacionCambiado,
} from "../correo/mensajeCorreoRecuperacion";
import { generarToken, hashToken } from "../invitaciones/credenciales";
import { normalizarCorreo } from "../moderacion/huellaCorreo";
import { demasiadasPeticiones, ErrorHttp } from "./errores";
import {
  exigirMutacion,
  exigirSesion,
  idiomaParaCorreo,
  ipDe,
  leerJson,
  sinContenido,
  type Servidor,
} from "./contexto";
import { exigirClaveDeCuenta } from "./manejadores";

export const PREFIJO_CONFIRMAR = "confirmar-recuperacion:";
export const VALIDEZ_CONFIRMAR_MS = 24 * 60 * 60_000;
export const ESPERA_CONFIRMAR_MS = 5 * 60_000;

const Poner = z
  .object({
    email: z.string().trim().min(3).max(254).email(),
    password: z.string().min(1).max(128),
  })
  .strict();

export async function correoRecuperacionPoner(req: Request, srv: Servidor): Promise<Response> {
  exigirMutacion(req, srv);
  const s = await exigirSesion(req, srv);
  const { email, password } = await leerJson(req, Poner);
  const correo = normalizarCorreo(email);
  const [u] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!u) throw new ErrorHttp(401, "unauthenticated");
  await exigirClaveDeCuenta(srv, req, u.id, password, `correo-rec:${u.id}`);

  const [previo] = await srv.bd
    .select()
    .from(verification)
    .where(eq(verification.identifier, PREFIJO_CONFIRMAR + u.id));
  if (previo) {
    const espera = previo.createdAt.getTime() + ESPERA_CONFIRMAR_MS - Date.now();
    if (espera > 0) throw demasiadasPeticiones(Math.ceil(espera / 1000));
  }

  // Igual al de acceso y ese ya verificado: no hace falta otro enlace.
  if (correo === u.email.toLowerCase() && u.emailVerified) {
    await srv.bd.transaction(async (tx) => {
      await tx
        .update(user)
        .set({ correoRecuperacion: correo, correoRecuperacionVerificado: true })
        .where(eq(user.id, u.id));
      await tx.delete(verification).where(eq(verification.identifier, PREFIJO_CONFIRMAR + u.id));
    });
    await anotar(srv.bd, {
      actor: u.id,
      propietario: u.id,
      accion: "cuenta.correo_recuperacion_poner",
      ip: ipDe(req),
    });
    return sinContenido();
  }

  const token = generarToken();
  const caduca = new Date(Date.now() + VALIDEZ_CONFIRMAR_MS);
  await srv.bd.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ correoRecuperacion: correo, correoRecuperacionVerificado: false })
      .where(eq(user.id, u.id));
    await tx.delete(verification).where(eq(verification.identifier, PREFIJO_CONFIRMAR + u.id));
    await tx.insert(verification).values({
      id: randomUUID(),
      identifier: PREFIJO_CONFIRMAR + u.id,
      value: hashToken(token),
      expiresAt: caduca,
    });
  });
  await anotar(srv.bd, {
    actor: u.id,
    propietario: u.id,
    accion: "cuenta.correo_recuperacion_poner",
    ip: ipDe(req),
  });
  try {
    await srv.correo.enviar(
      mensajeConfirmarCorreoRecuperacion(
        correo,
        `${srv.origenPanel}/confirm-recovery-email?t=${token}`,
        caduca,
        await idiomaParaCorreo(srv, req, u.id),
        srv.origenPanel,
      ),
    );
  } catch {
    // Si el correo no sale, la persona puede volver a pedirlo pasados 5 minutos.
  }
  return sinContenido();
}

const SoloToken = z.object({ token: z.string().min(20).max(100) }).strict();

export async function correoRecuperacionConfirmar(req: Request, srv: Servidor): Promise<Response> {
  const { token } = await leerJson(req, SoloToken);
  const ip = ipDe(req);
  const clave = `sin-cuenta:${randomUUID()}`;
  const espera = srv.limitador.bloqueo(ip, clave);
  if (espera !== null) throw demasiadasPeticiones(espera);

  const [f] = await srv.bd
    .select()
    .from(verification)
    .where(
      and(
        eq(verification.value, hashToken(token)),
        like(verification.identifier, `${PREFIJO_CONFIRMAR}%`),
      ),
    );
  const idUsuario = f?.identifier.slice(PREFIJO_CONFIRMAR.length);
  const [u] = idUsuario ? await srv.bd.select().from(user).where(eq(user.id, idUsuario)) : [];
  if (!f || !u || !u.correoRecuperacion || f.expiresAt.getTime() <= Date.now()) {
    if (f) await srv.bd.delete(verification).where(eq(verification.id, f.id));
    srv.limitador.registrarFallo(ip, clave);
    throw new ErrorHttp(422, "invalid_token");
  }
  await srv.bd.transaction(async (tx) => {
    await tx.update(user).set({ correoRecuperacionVerificado: true }).where(eq(user.id, u.id));
    await tx.delete(verification).where(eq(verification.id, f.id));
  });
  await anotar(srv.bd, {
    actor: u.id,
    propietario: u.id,
    accion: "cuenta.correo_recuperacion_confirmar",
    ip,
  });
  try {
    await srv.correo.enviar(
      mensajeCorreoRecuperacionCambiado(
        u.email,
        false,
        await idiomaParaCorreo(srv, req, u.id),
        srv.origenPanel,
      ),
    );
  } catch {
    // Ya está confirmado; el aviso es un extra.
  }
  return sinContenido();
}

const SoloClave = z.object({ password: z.string().min(1).max(128) }).strict();

export async function correoRecuperacionQuitar(req: Request, srv: Servidor): Promise<Response> {
  exigirMutacion(req, srv);
  const s = await exigirSesion(req, srv);
  const { password } = await leerJson(req, SoloClave);
  const [u] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!u) throw new ErrorHttp(401, "unauthenticated");
  await exigirClaveDeCuenta(srv, req, u.id, password, `correo-rec:${u.id}`);
  if (!u.correoRecuperacion) return sinContenido();
  await srv.bd.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ correoRecuperacion: null, correoRecuperacionVerificado: false })
      .where(eq(user.id, u.id));
    await tx.delete(verification).where(eq(verification.identifier, PREFIJO_CONFIRMAR + u.id));
  });
  await anotar(srv.bd, {
    actor: u.id,
    propietario: u.id,
    accion: "cuenta.correo_recuperacion_quitar",
    ip: ipDe(req),
  });
  try {
    await srv.correo.enviar(
      mensajeCorreoRecuperacionCambiado(
        u.email,
        true,
        await idiomaParaCorreo(srv, req, u.id),
        srv.origenPanel,
      ),
    );
  } catch {
    // Ya está quitado; el aviso es un extra.
  }
  return sinContenido();
}
