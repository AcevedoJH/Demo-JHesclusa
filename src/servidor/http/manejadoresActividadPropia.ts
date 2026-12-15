/**
 * `GET /me/security-activity` — «Actividad de mi cuenta» (punto 10 del plan de ajustes, 2026-12-16): la propia
 * persona ve los últimos movimientos IMPORTANTES de SU cuenta (entradas, dispositivos nuevos, cambios de contraseña,
 * del correo o del 2FA, sesiones cerradas, tokens y servidores), para detectar algo que no hizo ella.
 *
 * Es deliberadamente MÁS ESTRECHO que el registro completo del titular (`/admin/users/:id/activity`, decisión
 * 2026-12-12: ese sigue siendo solo del titular): solo acciones de una lista cerrada, hechas por la propia persona o
 * por el sistema sobre su cuenta, SIN IP, SIN intentos fallidos de acceso, SIN lo que haga el titular ni la
 * moderación, y sin detalles. Últimos 90 días, máximo 50 entradas. Consultarlo no deja rastro (es solo lectura de lo suyo).
 */
import { and, desc, eq, gte, inArray, or } from "drizzle-orm";
import { auditoria } from "../bd/esquema";
import { exigirSesion, json, type Servidor } from "./contexto";

/** Lo único que la persona puede ver de su propia auditoría. */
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
