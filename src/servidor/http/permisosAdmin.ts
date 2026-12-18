/**
 * Control de acceso de las rutas `/admin/*` (BE-13, doc 20 §3.10): titular, o delegado con el permiso VIGENTE.
 *
 * Se comprueba en CADA petición contra `admin_grants` (no se guarda en la sesión): al revocar o caducar un
 * permiso, la persona lo pierde en su siguiente clic. Un delegado necesita además el 2FA activado.
 * Sin permiso, `403 forbidden` (sin decir qué permiso faltaba ni si existe la ruta).
 *
 * Niveles (18/12/2026): cada permiso es de un ÁREA y un NIVEL (`users_manage`, `moderation_view`…); «gestionar»
 * incluye el nivel bajo porque `permisosVigentes` ya devuelve lo implícito. Las acciones que son SOLO del
 * titular (bloquear, borrar, cambiar roles, datos de evasión) no pasan por aquí: usan `exigirTitular`.
 */
import { permisosVigentes, PERMISOS_ADMIN, type PermisoAdmin } from "../admin/permisos";
import { ErrorHttp } from "./errores";
import { autorizar, type Autorizado } from "./manejadoresCola";
import type { Servidor } from "./contexto";

export type AutorizadoAdmin = Autorizado & { permisos: readonly PermisoAdmin[] };

/** Titular (todos los permisos) o delegado con alguno de `permisos` vigente y 2FA; si no, `403`. */
export async function exigirPermiso(
  req: Request,
  srv: Servidor,
  ...permisos: [PermisoAdmin, ...PermisoAdmin[]]
): Promise<AutorizadoAdmin> {
  const a = await autorizar(req, srv);
  if (a.rol === "owner") return { ...a, permisos: PERMISOS_ADMIN };
  if (!a.dosFactores) throw new ErrorHttp(403, "forbidden");
  const vigentes = await permisosVigentes(srv.bd, a.idUsuario);
  if (!permisos.some((p) => vigentes.includes(p))) throw new ErrorHttp(403, "forbidden");
  return { ...a, permisos: vigentes };
}
