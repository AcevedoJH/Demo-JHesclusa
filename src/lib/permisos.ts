/**
 * Who can see and use what in administration.
 *  - The OWNER (`owner`) can do everything.
 *  - A delegated ADMINISTRATOR (`admin`) only what the owner granted (`permisos`).
 *  - A normal user sees nothing of administration.
 * IMPORTANT: this only decides what is SHOWN. The real check is always done on the server
 * on every request (so hiding a menu is never protection by itself).
 */
import type { PermisoAdmin, Usuario } from "@/datos/tipos";

/** What a screen requires: being the owner or having a specific permission. */
export type Requisito = "owner" | PermisoAdmin;

/** All permissions, in canonical order (the owner has them all). */
export const PERMISOS_ADMIN: readonly PermisoAdmin[] = [
  "users_view",
  "users_manage",
  "moderation_view",
  "moderation_manage",
  "invitations_send",
  "invitations_manage",
];

/** Each high level includes the low one of its area. */
const IMPLICA: Partial<Record<PermisoAdmin, PermisoAdmin>> = {
  users_manage: "users_view",
  moderation_manage: "moderation_view",
  invitations_manage: "invitations_send",
};

/** Adds what is implicit ("manage" ⇒ the low level), without repeats and in canonical order. */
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

/** Should the menu's "Administration" section be visible? */
export function veAdministracion(usuario: Usuario): boolean {
  return usuario.rol === "owner" || (usuario.rol === "admin" && usuario.permisos.length > 0);
}
