/**
 * Cancela la baja programada de una cuenta (BE-14). Se usa en dos sitios:
 *  - al iniciar sesión con éxito (también tras el segundo factor): volver a entrar equivale a arrepentirse;
 *  - en `POST /me/cancel-deletion` (botón explícito).
 * Devuelve `true` si había una baja pendiente y se canceló. Idempotente.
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
    // Si la baja venía de la inactividad, también se borra el aviso: el reloj de los 12 meses empieza de nuevo.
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
