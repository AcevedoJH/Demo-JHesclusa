/**
 * Quién puede ver y usar qué en la administración (doc 20 §3.10).
 *  - El TITULAR (`owner`) puede todo.
 *  - Un ADMINISTRADOR delegado (`admin`) solo lo que el titular le concedió (`permisos`).
 *  - Un usuario normal no ve nada de administración.
 * IMPORTANTE: esto solo decide qué se MUESTRA. La comprobación real se hace siempre en el servidor
 * en cada petición (por eso ocultar un menú nunca es una protección por sí sola).
 */
import type { PermisoAdmin, Usuario } from "@/datos/tipos";

/** Lo que exige una pantalla: ser el titular o tener un permiso concreto. */
export type Requisito = "owner" | PermisoAdmin;

/** Todos los permisos, en orden canónico (el titular los tiene todos). */
export const PERMISOS_ADMIN: readonly PermisoAdmin[] = [
  "users_view",
  "users_manage",
  "moderation_view",
  "moderation_manage",
  "invitations_send",
  "invitations_manage",
];

/** Cada nivel alto incluye el bajo de su área. */
const IMPLICA: Partial<Record<PermisoAdmin, PermisoAdmin>> = {
  users_manage: "users_view",
  moderation_manage: "moderation_view",
  invitations_manage: "invitations_send",
};

/** Añade lo implícito («gestionar» ⇒ el nivel bajo), sin repetidos y en orden canónico. */
export function expandirPermisos(permisos: readonly PermisoAdmin[]): PermisoAdmin[] {
  const set = new Set<PermisoAdmin>();
  for (const p of permisos) {
    set.add(p);
    const bajo = IMPLICA[p];
    if (bajo) set.add(bajo);
  }
  return PERMISOS_ADMIN.filter((p) => set.has(p));
}

export function cumple(usuario: Usuario, requisito: Requisito): boolean {
  if (usuario.rol === "owner") return true;
  if (requisito === "owner") return false;
  return usuario.rol === "admin" && expandirPermisos(usuario.permisos).includes(requisito);
}

/** ¿Debe verse la sección «Administración» del menú? */
export function veAdministracion(usuario: Usuario): boolean {
  return usuario.rol === "owner" || (usuario.rol === "admin" && usuario.permisos.length > 0);
}
