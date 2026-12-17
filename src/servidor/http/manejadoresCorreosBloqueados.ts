/**
 * Levantar el bloqueo de un correo (BE-16 bis; doc 11 §12 y doc 32). SOLO el titular.
 *
 *   `POST /admin/blocked-emails/unblock` `{ email, reason }` → `204`
 *
 * Contexto: al BORRAR una cuenta por incumplimiento, la huella de su correo queda en `correos_bloqueados` y ese
 * correo ya no se puede invitar, registrar ni usar en un cambio de correo (`409 email_blocked`). El titular puede
 * levantar ese bloqueo para UN correo concreto, bajo su responsabilidad. Cómo se llega aquí: al invitar a un correo
 * bloqueado, la respuesta del titular trae la categoría y la fecha del bloqueo (la «detección»); solo entonces su
 * pantalla ofrece el botón. Nadie tiene que saber de antemano si un correo estaba bloqueado.
 *
 * Garantías:
 *  - Solo `role = owner`, con 2FA fuerte (`autorizar`) y la contraseña confirmada hace poco (`/auth/reauth`). La
 *    confirmación se GASTA con cada levantamiento. No existe permiso delegable para esto: un delegado con todos los
 *    permisos recibe 403, igual que cualquier otra cuenta.
 *  - Se busca por la HUELLA del correo (la misma que al bloquear): `nombre+x@` o los puntos de Gmail son el mismo
 *    correo, así que también quedan desbloqueados.
 *  - Si no había bloqueo, `404` (no se borra nada ni se anota nada).
 *  - Auditoría `moderacion.levantar_bloqueo_correo` con la categoría que tenía y el motivo; NUNCA el correo en claro.
 *  - No reactiva nada (la cuenta ya no existe), no toca las huellas de IP ni las señales de evasión y no avisa a
 *    nadie por correo. La persona vuelve a pasar por invitación, edad, términos y verificación del correo.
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

/** Motivo obligatorio: queda en la auditoría para poder explicar después por qué se levantó. */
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
  // Solo el titular. Comprobado ANTES de leer el cuerpo: a nadie más se le contesta otra cosa que 403.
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

  // La confirmación de contraseña se gasta: otro levantamiento exige volver a escribirla.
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
