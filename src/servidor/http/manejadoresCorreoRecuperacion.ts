/**
 * OPTIONAL recovery email:
 *   - `PUT /me/recovery-email {email}`                with session (WITHOUT password): stores it and sends a
 *                                                      confirmation link to THAT email. Until confirmed it is not used.
 *   - `POST /auth/recovery-email/confirm {token}`     public: confirms it from the email itself.
 *   - `DELETE /me/recovery-email`                     with session (WITHOUT password): removes it.
 *
 * Rules:
 *   - It may be EQUAL to the sign-in one (many people only have one): that is their responsibility and they are told nothing.
 *     If it matches the sign-in one and that is already verified, it is confirmed at once (already proven).
 *   - It does NOT ask for a password (it is not a high-security setting and the person is already
 *     inside their account; the double confirmation when changing/removing it is on the screen). 1 request every 5 minutes.
 *   - Single-use link, 24 h, stored only as SHA-256 (`verification` table, `identifier` =
 *     `confirmar-recuperacion:<accountId>`). Bad, expired or spent token: the same `invalid_token`.
 *   - NO notice email is sent for setting, confirming, changing or removing (do not fill the mailbox or spend quota).
 *     Everything is recorded in the account audit trail.
 */
import { randomUUID } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { user, verification } from "../bd/esquema";
import { mensajeConfirmarCorreoRecuperacion } from "../correo/mensajeCorreoRecuperacion";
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

export const PREFIJO_CONFIRMAR = "confirmar-recuperacion:";
export const VALIDEZ_CONFIRMAR_MS = 24 * 60 * 60_000;
export const ESPERA_CONFIRMAR_MS = 5 * 60_000;

const Poner = z
  .object({
    email: z.string().trim().min(3).max(254).email(),
  })
  .strict();

export async function correoRecuperacionPoner(req: Request, srv: Servidor): Promise<Response> {
  exigirMutacion(req, srv);
  const s = await exigirSesion(req, srv);
  const { email } = await leerJson(req, Poner);
  const correo = normalizarCorreo(email);
  const [u] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!u) throw new ErrorHttp(401, "unauthenticated");

  const [previo] = await srv.bd
    .select()
    .from(verification)
    .where(eq(verification.identifier, PREFIJO_CONFIRMAR + u.id));
  if (previo) {
    const espera = previo.createdAt.getTime() + ESPERA_CONFIRMAR_MS - Date.now();
    if (espera > 0) throw demasiadasPeticiones(Math.ceil(espera / 1000));
  }

  // Equal to the sign-in one and that already verified: another link is not needed.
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
    // If the email does not go out, the person can ask again after 5 minutes.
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
  return sinContenido();
}

export async function correoRecuperacionQuitar(req: Request, srv: Servidor): Promise<Response> {
  exigirMutacion(req, srv);
  const s = await exigirSesion(req, srv);
  const [u] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!u) throw new ErrorHttp(401, "unauthenticated");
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
  return sinContenido();
}
