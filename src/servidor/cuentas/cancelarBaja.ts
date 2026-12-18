/**
 * Cancels an account's scheduled deletion. Used in two places:
 *  - on a successful sign-in (also after the second factor): signing in again amounts to changing one's mind;
 *  - in `POST /me/cancel-deletion` (explicit button).
 * Returns `true` if there was a pending deletion and it was cancelled. Idempotent.
 */
import { and, eq, isNotNull } from "drizzle-orm";
import { anotar } from "../auditoria";
import { user } from "../bd/esquema";
import type { Servidor } from "../http/contexto";

export async function cancelarBajaPendiente(
  srv: Servidor,
  idUsuario: string,
  ip: string,
): Promise<boolean> {
  const r = await srv.bd
    .update(user)
    // If the deletion came from inactivity, the notice is also erased: the 12-month clock starts again.
    .set({ bajaProgramadaEn: null, avisoInactividadEn: null })
    .where(and(eq(user.id, idUsuario), isNotNull(user.bajaProgramadaEn)))
    .returning({ id: user.id });
  if (r.length === 0) return false;
  await anotar(srv.bd, {
    actor: idUsuario,
    propietario: idUsuario,
    accion: "cuenta.baja_cancelar",
    ip,
  });
  return true;
}
