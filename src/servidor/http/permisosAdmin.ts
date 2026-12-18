/**
 * Access control of the `/admin/*` routes: the owner, or a delegate with the STANDING permission.
 *
 * It is checked on EVERY request against `admin_grants` (it is not stored in the session): when a permission is revoked or
 * expires, the person loses it on their next click. A delegate also needs 2FA enabled.
 * Without permission, `403 forbidden` (without saying which permission was missing nor whether the route exists).
 *
 * Levels: each permission belongs to an AREA and a LEVEL (`users_manage`, `moderation_view`…); "manage"
 * includes the lower level because `permisosVigentes` already returns what is implied. Actions that are the owner's ONLY
 * (block, delete, change roles, evasion data) do not go through here: they use `exigirTitular`.
 */
import { permisosVigentes, PERMISOS_ADMIN, type PermisoAdmin } from "../admin/permisos";
import { ErrorHttp } from "./errores";
import { autorizar, type Autorizado } from "./manejadoresCola";
import type { Servidor } from "./contexto";

export type AutorizadoAdmin = Autorizado & { permisos: readonly PermisoAdmin[] };

/** Owner (all permissions) or delegate with any of `permisos` standing and 2FA; otherwise `403`. */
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
