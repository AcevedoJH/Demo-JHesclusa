/**
 * Verificación del correo (BE-12 a4):
 *   - `POST /auth/verify-email {token}`       público: consume el enlace del correo y marca `emailVerified`.
 *   - `POST /auth/verify-email/resend`        con sesión: manda otro enlace (espera de 10 min entre envíos).
 *
 * Se apoya en la tabla `verification` de la librería: `identifier = verificar-correo:<idCuenta>`, `value` = SHA-256
 * del token (el token solo existe en el correo). Un enlace nuevo invalida el anterior. Caduca a las 24 h.
 *
 * Decisión: NO se bloquea el inicio de sesión por no tener el correo verificado (sin proveedor de correo conectado
 * nadie podría entrar). La verificación queda registrada y `GET /me` la expone (`email_verified`) para que la interfaz
 * la pida y para que BE-13 pueda exigirla antes de dar permisos de delegado.
 *
 * Respuestas neutras: un token desconocido, caducado o ya gastado da el mismo `invalid_token`.
 */
import { randomUUID } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { user, verification } from "../bd/esquema";
import { mensajeVerificacion } from "../correo/mensajeVerificacion";
import { generarToken, hashToken } from "../invitaciones/credenciales";
import { demasiadasPeticiones, ErrorHttp } from "./errores";
import {
  exigirMutacion,
  exigirSesion,
  idiomaParaCorreo,
  ipDe,
  json,
  leerJson,
  sinContenido,
  type Servidor,
} from "./contexto";

const PREFIJO = "verificar-correo:";
export const VALIDEZ_VERIFICACION_MS = 24 * 60 * 60_000;
export const ESPERA_VERIFICACION_MS = 10 * 60_000;

/** Crea un enlace nuevo (borrando los anteriores de esa cuenta) y lo manda por el enviador. Nunca lanza. */
export async function emitirVerificacion(
  srv: Servidor,
  idUsuario: string,
  correo: string,
  idioma: "es" | "en",
): Promise<{ entregado: boolean }> {
  const token = generarToken();
  const caduca = new Date(Date.now() + VALIDEZ_VERIFICACION_MS);
  await srv.bd.transaction(async (tx) => {
    await tx.delete(verification).where(eq(verification.identifier, PREFIJO + idUsuario));
    await tx.insert(verification).values({
      id: randomUUID(),
      identifier: PREFIJO + idUsuario,
      value: hashToken(token),
      expiresAt: caduca,
    });
  });
  try {
    return await srv.correo.enviar(
      mensajeVerificacion(
        correo,
        `${srv.origenPanel}/verify-email?t=${token}`,
        caduca,
        idioma,
        srv.origenPanel,
      ),
    );
  } catch {
    return { entregado: false }; // un fallo del proveedor no debe romper el registro
  }
}

export async function verificarCorreo(req: Request, srv: Servidor): Promise<Response> {
  const { token } = await leerJson(req, z.object({ token: z.string().min(20).max(100) }).strict());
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
  if (!f || f.expiresAt.getTime() <= Date.now()) {
    if (f) await srv.bd.delete(verification).where(eq(verification.id, f.id));
    srv.limitador.registrarFallo(ip, clave);
    throw new ErrorHttp(422, "invalid_token");
  }
  const idUsuario = f.identifier.slice(PREFIJO.length);
  await srv.bd.transaction(async (tx) => {
    await tx.update(user).set({ emailVerified: true }).where(eq(user.id, idUsuario));
    await tx.delete(verification).where(eq(verification.id, f.id));
  });
  await anotar(srv.bd, {
    actor: idUsuario,
    propietario: idUsuario,
    accion: "cuenta.verificar_correo",
    ip,
  });
  return sinContenido();
}

export async function reenviarVerificacion(req: Request, srv: Servidor): Promise<Response> {
  exigirMutacion(req, srv);
  const s = await exigirSesion(req, srv);
  const [u] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!u) throw new ErrorHttp(401, "unauthenticated");
  if (u.emailVerified) throw new ErrorHttp(409, "already_verified");
  const [previo] = await srv.bd
    .select()
    .from(verification)
    .where(eq(verification.identifier, PREFIJO + u.id));
  if (previo) {
    const espera = previo.createdAt.getTime() + ESPERA_VERIFICACION_MS - Date.now();
    if (espera > 0) throw demasiadasPeticiones(Math.ceil(espera / 1000));
  }
  const { entregado } = await emitirVerificacion(
    srv,
    u.id,
    u.email,
    await idiomaParaCorreo(srv, req, u.id),
  );
  return json({ delivered: entregado }, 202);
}
