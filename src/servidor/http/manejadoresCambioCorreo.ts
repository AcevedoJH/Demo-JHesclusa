/**
 * Cambio de la dirección de correo (BE-2, doc 20 §3.4):
 *   - `PATCH /me {email, password}`                    con sesión y contraseña: pide el cambio; enlace al correo NUEVO.
 *   - `POST /auth/email-change/confirm {token}`        público: confirma desde el correo nuevo; el cambio ya vale y se
 *                                                      avisa al correo ANTIGUO con un enlace para revertirlo (7 días).
 *   - `POST /auth/email-change/revert {token}`         público: revierte durante 7 días; cierra TODAS las sesiones.
 *
 * Garantías:
 *   - Reautenticación con la contraseña (con el mismo límite de fallos progresivo que el resto) y 1 petición cada 5 min.
 *   - Un enlace nuevo invalida el anterior. De los enlaces solo se guarda su SHA-256. Todo token malo, caducado o ya
 *     gastado da el mismo `invalid_token`.
 *   - NO se revela si la dirección nueva ya tiene cuenta o está bloqueada: la respuesta es la misma, pero no se manda nada.
 *   - Al confirmar, la dirección queda marcada como verificada (la persona acaba de demostrar que la controla).
 *   - Al revertir se vuelve a la dirección antigua y se cierran todas las sesiones: quien lo revierte sospecha que alguien
 *     entró; el correo le recuerda cambiar la contraseña.
 */
import { and, eq, lt, or, isNull } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { cambiosCorreo, correosBloqueados, session, user } from "../bd/esquema";
import {
  mensajeCambioRevertido,
  mensajeConfirmarCorreoNuevo,
  mensajeCorreoCambiado,
} from "../correo/mensajeCambioCorreo";
import { generarToken, hashToken } from "../invitaciones/credenciales";
import { huellaCorreo, normalizarCorreo } from "../moderacion/huellaCorreo";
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
import { randomUUID } from "node:crypto";

export const VALIDEZ_CONFIRMACION_MS = 24 * 60 * 60_000;
export const PLAZO_REVERTIR_MS = 7 * 24 * 60 * 60_000;
export const ESPERA_CAMBIO_MS = 5 * 60_000;

const Peticion = z
  .object({
    email: z.string().trim().min(3).max(254).email(),
    password: z.string().min(1).max(128),
  })
  .strict();

export async function cambioCorreoPedir(req: Request, srv: Servidor): Promise<Response> {
  exigirMutacion(req, srv);
  const s = await exigirSesion(req, srv);
  const { email, password } = await leerJson(req, Peticion);
  const nuevo = normalizarCorreo(email);
  const [u] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!u) throw new ErrorHttp(401, "unauthenticated");
  if (nuevo === u.email.toLowerCase()) throw new ErrorHttp(422, "validation_failed");
  await exigirClaveDeCuenta(srv, req, u.id, password, `correo:${u.id}`);

  const [previo] = await srv.bd.select().from(cambiosCorreo).where(eq(cambiosCorreo.userId, u.id));
  if (previo && previo.estado === "pending") {
    const espera = previo.creadoEn.getTime() + ESPERA_CAMBIO_MS - Date.now();
    if (espera > 0) throw demasiadasPeticiones(Math.ceil(espera / 1000));
  }

  // ¿Ya existe una cuenta con esa dirección o está bloqueada? No se dice: simplemente no se manda nada.
  const [ocupada] = await srv.bd.select({ id: user.id }).from(user).where(eq(user.email, nuevo));
  const [bloqueada] = await srv.bd
    .select({ h: correosBloqueados.huella })
    .from(correosBloqueados)
    .where(eq(correosBloqueados.huella, huellaCorreo(srv.claveSello, nuevo)));
  if (ocupada || bloqueada) return sinContenido();

  const token = generarToken();
  const caduca = new Date(Date.now() + VALIDEZ_CONFIRMACION_MS);
  await srv.bd.transaction(async (tx) => {
    // Solo una petición abierta por cuenta: la nueva sustituye a la anterior. Un cambio ya confirmado (que se puede
    // revertir) NO se toca.
    await tx
      .delete(cambiosCorreo)
      .where(and(eq(cambiosCorreo.userId, u.id), eq(cambiosCorreo.estado, "pending")));
    await tx.insert(cambiosCorreo).values({
      id: randomUUID(),
      userId: u.id,
      correoAntiguo: u.email,
      correoNuevo: nuevo,
      tokenConfirmarHash: hashToken(token),
      caducaEn: caduca,
    });
  });
  await anotar(srv.bd, {
    actor: u.id,
    propietario: u.id,
    accion: "cuenta.cambiar_correo_pedir",
    ip: ipDe(req),
  });
  try {
    await srv.correo.enviar(
      mensajeConfirmarCorreoNuevo(
        nuevo,
        `${srv.origenPanel}/confirm-email-change?t=${token}`,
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

/** Cuenta el fallo contra la IP y responde el error neutro de siempre. */
function enlaceNoValido(srv: Servidor, ip: string, clave: string): never {
  srv.limitador.registrarFallo(ip, clave);
  throw new ErrorHttp(422, "invalid_token");
}

export async function cambioCorreoConfirmar(req: Request, srv: Servidor): Promise<Response> {
  const { token } = await leerJson(req, SoloToken);
  const ip = ipDe(req);
  const clave = `sin-cuenta:${randomUUID()}`;
  const espera = srv.limitador.bloqueo(ip, clave);
  if (espera !== null) throw demasiadasPeticiones(espera);

  const [f] = await srv.bd
    .select()
    .from(cambiosCorreo)
    .where(
      and(
        eq(cambiosCorreo.tokenConfirmarHash, hashToken(token)),
        eq(cambiosCorreo.estado, "pending"),
      ),
    );
  if (!f || f.caducaEn.getTime() <= Date.now()) {
    if (f) await srv.bd.delete(cambiosCorreo).where(eq(cambiosCorreo.id, f.id));
    return enlaceNoValido(srv, ip, clave);
  }
  const [ocupada] = await srv.bd
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, f.correoNuevo));
  if (ocupada) {
    await srv.bd.delete(cambiosCorreo).where(eq(cambiosCorreo.id, f.id));
    return enlaceNoValido(srv, ip, clave);
  }

  const tokenRevertir = generarToken();
  const hasta = new Date(Date.now() + PLAZO_REVERTIR_MS);
  await srv.bd.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ email: f.correoNuevo, emailVerified: true })
      .where(eq(user.id, f.userId));
    await tx
      .update(cambiosCorreo)
      .set({
        estado: "confirmed",
        confirmadoEn: new Date(),
        revertirHasta: hasta,
        tokenRevertirHash: hashToken(tokenRevertir),
      })
      .where(eq(cambiosCorreo.id, f.id));
  });
  await anotar(srv.bd, {
    actor: f.userId,
    propietario: f.userId,
    accion: "cuenta.cambiar_correo",
    ip,
  });
  try {
    await srv.correo.enviar(
      mensajeCorreoCambiado(
        f.correoAntiguo,
        `${srv.origenPanel}/revert-email-change?t=${tokenRevertir}`,
        hasta,
        await idiomaParaCorreo(srv, req, f.userId),
        srv.origenPanel,
      ),
    );
  } catch {
    // El cambio ya está hecho; el aviso es un extra.
  }
  return sinContenido();
}

export async function cambioCorreoRevertir(req: Request, srv: Servidor): Promise<Response> {
  const { token } = await leerJson(req, SoloToken);
  const ip = ipDe(req);
  const clave = `sin-cuenta:${randomUUID()}`;
  const espera = srv.limitador.bloqueo(ip, clave);
  if (espera !== null) throw demasiadasPeticiones(espera);

  const [f] = await srv.bd
    .select()
    .from(cambiosCorreo)
    .where(
      and(
        eq(cambiosCorreo.tokenRevertirHash, hashToken(token)),
        eq(cambiosCorreo.estado, "confirmed"),
      ),
    );
  if (!f || !f.revertirHasta || f.revertirHasta.getTime() <= Date.now()) {
    if (f) await srv.bd.delete(cambiosCorreo).where(eq(cambiosCorreo.id, f.id));
    return enlaceNoValido(srv, ip, clave);
  }
  // Si en estos días otra persona se ha quedado con la dirección antigua, no se puede devolver.
  const [ocupada] = await srv.bd
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, f.correoAntiguo));
  if (ocupada) {
    await srv.bd.delete(cambiosCorreo).where(eq(cambiosCorreo.id, f.id));
    return enlaceNoValido(srv, ip, clave);
  }

  await srv.bd.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ email: f.correoAntiguo, emailVerified: true })
      .where(eq(user.id, f.userId));
    await tx.delete(session).where(eq(session.userId, f.userId));
    await tx.delete(cambiosCorreo).where(eq(cambiosCorreo.id, f.id));
  });
  await anotar(srv.bd, {
    actor: f.userId,
    propietario: f.userId,
    accion: "cuenta.revertir_correo",
    ip,
  });
  try {
    await srv.correo.enviar(
      mensajeCambioRevertido(
        f.correoAntiguo,
        await idiomaParaCorreo(srv, req, f.userId),
        srv.origenPanel,
      ),
    );
  } catch {
    // Ya está revertido; el aviso es un extra.
  }
  return sinContenido();
}

/** Tarea diaria: borra las peticiones sin confirmar caducadas y los cambios cuyo plazo de reversión ya pasó. */
export async function limpiarCambiosCorreo(srv: Pick<Servidor, "bd">): Promise<void> {
  const ahora = new Date();
  await srv.bd
    .delete(cambiosCorreo)
    .where(
      or(
        and(eq(cambiosCorreo.estado, "pending"), lt(cambiosCorreo.caducaEn, ahora)),
        and(eq(cambiosCorreo.estado, "confirmed"), lt(cambiosCorreo.revertirHasta, ahora)),
        and(eq(cambiosCorreo.estado, "confirmed"), isNull(cambiosCorreo.revertirHasta)),
      ),
    );
}
