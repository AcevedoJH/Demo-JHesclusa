/**
 * Baja de la cuenta por la propia persona (BE-14 b1, doc 20 §3.8):
 *   - `DELETE /me`                 pide la baja: se programa para dentro de 14 días (periodo de gracia).
 *   - `POST /me/cancel-deletion`   la cancela mientras dure ese plazo («Reactivar cuenta»). Iniciar sesión NO la
 *     cancela sola: con la baja pendiente la sesión queda limitada (`403 deletion_pending`) hasta que se pulse ese botón.
 * La purga real al vencer el plazo es el paso b2.
 *
 * Reglas:
 *  - Hay que escribir la contraseña en la petición (`{password}`); los fallos cuentan contra el límite del acceso.
 *  - El titular no se da de baja por aquí (`owner_immutable`).
 *  - **Quien tiene o tuvo una penalización NO puede darse de baja por sí mismo** (doc 11 §12.4): una suspensión, un
 *    bloqueo o un aviso vigente dejan la cuenta como posible evidencia. Responde `409 deletion_blocked_by_penalty` y
 *    la interfaz ofrece la SOLICITUD por el formulario, que el titular tramita en un mes con motivo. La misma regla
 *    la impone la base de datos (disparador 0019), así que no hay forma de saltársela desde otra ruta.
 *  - Una cuenta suspendida o bloqueada ni siquiera llega aquí (`403 account_suspended`: es intocable).
 *  - Pedir la baja dos veces no mueve la fecha (idempotente).
 */
import { and, eq, inArray } from "drizzle-orm";
import { anotar } from "../auditoria";
import { cancelarBajaPendiente } from "../cuentas/cancelarBaja";
import { medidasCuenta, session, user } from "../bd/esquema";
import { z } from "zod";
import { ErrorHttp } from "./errores";
import {
  exigirMutacion,
  exigirSesion,
  exigirSesionLimitada,
  ipDe,
  json,
  leerJson,
  sinContenido,
  type Servidor,
} from "./contexto";
import { exigirClaveDeCuenta } from "./manejadores";

const Clave = z.object({ password: z.string().min(1).max(128) }).strict();

/** Días entre pedir la baja y la purga (se puede cancelar iniciando sesión). */
export const DIAS_DE_GRACIA_BAJA = 14;
const DIA_MS = 24 * 60 * 60_000;

export async function bajaSolicitar(req: Request, srv: Servidor): Promise<Response> {
  exigirMutacion(req, srv);
  const s = await exigirSesion(req, srv);
  const [u] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!u) throw new ErrorHttp(401, "unauthenticated");
  if (u.rol === "owner") throw new ErrorHttp(403, "owner_immutable");
  // La contraseña va en la propia petición (no hace falta un paso de reautenticación aparte). Fallo → 403 reauth_failed.
  const { password } = await leerJson(req, Clave);
  await exigirClaveDeCuenta(srv, req, u.id, password, `baja:${u.id}`);

  // ¿Tiene o tuvo una penalización? Avisos vigentes o suspensión/bloqueo en el historial (lo mismo que el disparador).
  const [historial] = await srv.bd
    .select({ id: medidasCuenta.id })
    .from(medidasCuenta)
    .where(and(eq(medidasCuenta.cuenta, u.id), inArray(medidasCuenta.tipo, ["suspend", "block"])))
    .limit(1);
  if (u.avisosN > 0 || historial) throw new ErrorHttp(409, "deletion_blocked_by_penalty");

  const fecha = u.bajaProgramadaEn ?? new Date(Date.now() + DIAS_DE_GRACIA_BAJA * DIA_MS);
  if (!u.bajaProgramadaEn) {
    await srv.bd
      .update(user)
      .set({ bajaProgramadaEn: fecha, avisoInactividadEn: null })
      .where(eq(user.id, u.id));
    await anotar(srv.bd, {
      actor: u.id,
      propietario: u.id,
      accion: "cuenta.baja_solicitar",
      ip: ipDe(req),
    });
  }
  // Se cierran todas sus sesiones (también esta): para seguir hay que volver a entrar, y entrar cancela la baja.
  // Sus servidores y tokens siguen funcionando hasta la purga.
  await srv.bd.delete(session).where(eq(session.userId, u.id));
  return json({ deletion_scheduled_for: fecha.toISOString().slice(0, 10) });
}

export async function bajaCancelar(req: Request, srv: Servidor): Promise<Response> {
  exigirMutacion(req, srv);
  const s = await exigirSesionLimitada(req, srv);
  const [u] = await srv.bd.select().from(user).where(eq(user.id, s.idUsuario));
  if (!u) throw new ErrorHttp(401, "unauthenticated");
  // Es la única ruta que admite la sesión «con baja pendiente»; una cuenta suspendida o bloqueada sigue siendo intocable.
  if (u.estado !== "active") throw new ErrorHttp(403, "account_suspended");
  await cancelarBajaPendiente(srv, u.id, ipDe(req));
  return sinContenido();
}
