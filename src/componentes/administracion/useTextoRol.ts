"use client";

/**
 * Devuelve una función que escribe el rol de una cuenta con sus permisos y caducidad:
 * «Usuario», «Titular» o «Administrador (Moderación + Invitaciones · hasta 2026-12-27)».
 */
import type { PermisoAdmin, RolUsuario } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { expandirPermisos } from "@/lib/permisos";
import { formatearFechaHora } from "@/lib/zonaHoraria";

/** Cómo se nombra cada permiso en una línea: solo el nivel más alto de cada área. */
const CORTO: Record<PermisoAdmin, ClaveTexto> = {
  users_view: "permUsersShortView",
  users_manage: "permUsersShortManage",
  moderation_view: "permModShortView",
  moderation_manage: "permModShortManage",
  invitations_send: "permInvShortSend",
  invitations_manage: "permInvShortManage",
};
const BAJO_DE: Partial<Record<PermisoAdmin, PermisoAdmin>> = {
  users_view: "users_manage",
  moderation_view: "moderation_manage",
  invitations_send: "invitations_manage",
};

export function useTextoRol() {
  const { t, idioma } = usePreferencias();
  return (rol: RolUsuario, permisos: PermisoAdmin[], caducaRol: string | null): string => {
    if (rol === "owner") return t("roleOwner");
    if (rol === "user") return t("roleUser");
    const todos = expandirPermisos(permisos);
    const lista = todos
      .filter((p) => {
        const alto = BAJO_DE[p];
        return !(alto && todos.includes(alto)); // el nivel bajo va implícito en el alto
      })
      .map((p) => t(CORTO[p]))
      .join(" + ");
    const hasta = caducaRol
      ? ` · ${t("permUntil", { d: formatearFechaHora(caducaRol, idioma) })}`
      : "";
    return `${t("roleAdminDeleg")} (${lista}${hasta})`;
  };
}
