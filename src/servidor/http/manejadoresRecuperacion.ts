/**
 * Password recovery by email:
 *   - `POST /auth/password/forgot {email}`        public: asks for the link. Response ALWAYS the same (`202`), whether or not the account exists.
 *   - `POST /auth/password/reset {token, new_password}`  public: consumes the link and sets the new password.
 *
 * Guarantees:
 *   - The link goes to the email the person types (the sign-in one or their already confirmed recovery email) and a COPY
 *     to the other of the two, if it exists. Typing the same one they sign in with is their business, with no warnings.
 *   - Single-use link, 30 minutes, stored only as a SHA-256 hash (`verification` table, `identifier` =
 *     `recuperar-clave:<accountId>`). Asking for another invalidates the previous.
 *   - It is NOT possible to find out whether an email has an account: same response and same time (the real work —database and
 *     email— is done "in the background", after answering). There is also a limit of 3 requests per hour per IP and
 *     a 5-minute wait between links for the same account.
 *   - Only accounts with their own password and not blocked. A suspended account CAN recover its password (it can
 *     sign in with a limited session to see its state and appeal).
 *   - On changing it ALL sessions are CLOSED (unless the person ticks "keep my sessions open") and an email NOTICE is sent. 2FA is NOT skipped: with it enabled, signing in with the
 *     new password still asks for the code.
 *   - An unknown, expired or already spent token gives the same `invalid_token`; failures count against the IP (same progressive
 *     limit as sign-in).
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

/** Background jobs in progress (tests wait for them to finish with `esperarRecuperaciones`). */
const pendientes = new Set<Promise<void>>();
export async function esperarRecuperaciones(): Promise<void> {
  while (pendientes.size > 0) await Promise.allSettled([...pendientes]);
}
function enSegundoPlano(trabajo: () => Promise<void>): void {
  const p = trabajo()
    .catch(() => undefined) // a failure here must never reach whoever asked for the link
    .finally(() => pendientes.delete(p));
  pendientes.add(p);
}

async function emitirRecuperacion(srv: Servidor, correo: string, idioma: "es" | "en") {
  // The account is identified by the sign-in email or, if there is none with it, by an ALREADY CONFIRMED recovery email
  // (only if it points to a SINGLE account: with two matches it is not guessed which one).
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
  // The link goes to the email the person typed; if they have a confirmed recovery email, a COPY goes to the other
  // of the two (so, if someone asks with the sign-in one, the person finds out at the recovery one and vice versa).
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
      // A failure in one mailbox does not prevent sending to the other.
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
    /** `false` by default: all sessions are closed. With `true` (checkbox "Keep my sessions open") they are not. */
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
    // The notice is an extra: if it fails, the password is already changed.
  }
  return sinContenido();
}
