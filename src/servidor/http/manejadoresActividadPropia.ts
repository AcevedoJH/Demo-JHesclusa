/**
 * `GET /me/security-activity` — "My account activity": the person sees the latest IMPORTANT events of THEIR account
 * (sign-ins, new devices, password, email or 2FA changes, closed sessions, tokens and servers), to spot something they did not do.
 *
 * It is deliberately NARROWER than the owner's full log (`/admin/users/:id/activity`, which stays owner-only):
 * only actions from a closed list, done by the person themself or by the system on their account, WITHOUT IP, WITHOUT failed
 * sign-in attempts, WITHOUT what the owner or moderation do, and without details. Last 90 days, at most 50 entries.
 * Querying it leaves no trace (it is a read of their own data).
 */
import { and, desc, eq, gte, inArray, or } from "drizzle-orm";
import { auditoria } from "../bd/esquema";
import { exigirSesion, json, type Servidor } from "./contexto";

/** The only thing the person can see of their own audit trail. */
export const ACCIONES_VISIBLES_PARA_LA_PERSONA = [
  "acceso.login",
  "acceso.login_2fa",
  "acceso.login_social",
  "acceso.dispositivo_nuevo",
  "dos_factores.activar",
  "dos_factores.activar_correo",
  "dos_factores.desactivar",
  "cuenta.cambiar_correo_pedir",
  "cuenta.cambiar_correo",
  "cuenta.revertir_correo",
  "cuenta.correo_recuperacion_poner",
  "cuenta.correo_recuperacion_confirmar",
  "cuenta.correo_recuperacion_quitar",
  "cuenta.verificar_correo",
  "cuenta.vincular_proveedor",
  "cuenta.desvincular_proveedor",
  "cuenta.exportar",
  "cuenta.baja_solicitar",
  "cuenta.baja_cancelar",
  "sesiones.cerrar_una",
  "sesiones.cerrar_otras",
  "token_gateway.crear",
  "token_gateway.revocar",
  "token_gateway.borrar",
  "servidor.registrar",
  "servidor.registrar_externo",
  "servidor.eliminar",
  "servidor.conectar",
  "servidor.desconectar",
] as const;

const DIAS = 90;
const MAX = 50;

export async function actividadPropia(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesion(req, srv);
  const desde = new Date(Date.now() - DIAS * 86_400_000);
  const filas = await srv.bd
    .select({ id: auditoria.id, cuando: auditoria.cuando, accion: auditoria.accion })
    .from(auditoria)
    .where(
      and(
        eq(auditoria.propietario, s.idUsuario),
        or(eq(auditoria.actor, s.idUsuario), eq(auditoria.actor, "sistema")),
        inArray(auditoria.accion, [...ACCIONES_VISIBLES_PARA_LA_PERSONA]),
        gte(auditoria.cuando, desde),
      ),
    )
    .orderBy(desc(auditoria.cuando))
    .limit(MAX);
  return json({
    entries: filas.map((f) => ({ id: f.id, at: f.cuando.toISOString(), action: f.accion })),
  });
}
