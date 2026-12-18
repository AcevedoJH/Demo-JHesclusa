/**
 * Lifting the block on an email. Owner ONLY.
 *
 *   `POST /admin/blocked-emails/unblock` `{ email, reason }` → `204`
 *
 * Context: when an account is DELETED for a breach, the fingerprint of its email stays in `correos_bloqueados` and that
 * email can no longer be invited, registered or used in an email change (`409 email_blocked`). The owner can lift that
 * block for ONE specific email, on their own responsibility. How it gets here: when inviting a blocked email, the
 * owner's response carries the category and date of the block (the "detection"); only then does their screen
 * offer the button. Nobody has to know beforehand whether an email was blocked.
 *
 * Guarantees:
 *  - Only `role = owner`, with strong 2FA (`autorizar`) and the password confirmed recently (`/auth/reauth`). The
 *    confirmation is SPENT with each lifting. There is no delegable permission for this: a delegate with all
 *    permissions gets 403, like any other account.
 *  - It is looked up by the email's FINGERPRINT (the same one used when blocking): `name+x@` or Gmail dots are the same
 *    email, so they are unblocked too.
 *  - If there was no block, `404` (nothing is deleted or recorded).
 *  - Audit `moderacion.levantar_bloqueo_correo` with the category it had and the reason; NEVER the email in clear.
 *  - It reactivates nothing (the account no longer exists), does not touch the IP fingerprints or evasion signals and notifies
 *    nobody by email. The person goes through invitation, age, terms and email verification again.
 */
import { eq } from "drizzle-orm";
import { z } from "zod";
import { olvidarReautenticacion, reautenticadaReciente } from "../auth/reautenticacion";
import { anotar } from "../auditoria";
import { correosBloqueados } from "../bd/esquema";
import { huellaCorreo, normalizarCorreo } from "../moderacion/huellaCorreo";
import { cadenaLimpia } from "../moderacion/texto";
import { autorizar } from "./manejadoresCola";
import { ErrorHttp, noEncontrado } from "./errores";
import { ipDe, leerJson, sinContenido, type Servidor } from "./contexto";

/** Mandatory reason: it stays in the audit trail so it can later be explained why it was lifted. */
export const MOTIVO_MIN = 10;
export const MOTIVO_MAX = 500;

const Levantar = z
  .object({
    email: z.string().trim().min(3).max(254).email(),
    reason: cadenaLimpia(z.string().trim().min(MOTIVO_MIN).max(MOTIVO_MAX)),
  })
  .strict();

export async function correoDesbloquear(req: Request, srv: Servidor): Promise<Response> {
  const a = await autorizar(req, srv);
  // Owner only. Checked BEFORE reading the body: nobody else is answered with anything but 403.
  if (a.rol !== "owner") throw new ErrorHttp(403, "forbidden");
  if (!reautenticadaReciente(a.sesion)) throw new ErrorHttp(403, "reauth_required");
  const c = await leerJson(req, Levantar);
  const huella = huellaCorreo(srv.claveSello, normalizarCorreo(c.email));

  const borradas = await srv.bd
    .delete(correosBloqueados)
    .where(eq(correosBloqueados.huella, huella))
    .returning({ categoria: correosBloqueados.categoria, desde: correosBloqueados.creadoEn });
  const fila = borradas[0];
  if (!fila) throw noEncontrado();

  // The password confirmation is spent: another lifting requires typing it again.
  olvidarReautenticacion(a.sesion);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    accion: "moderacion.levantar_bloqueo_correo",
    detalles: {
      categoria: fila.categoria,
      bloqueadoDesde: fila.desde.toISOString().slice(0, 10),
      motivo: c.reason,
    },
    ip: ipDe(req),
  });
  return sinContenido();
}
