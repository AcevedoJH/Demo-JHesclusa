"use client";

/**
 * Devuelve una función que escribe el rol de una cuenta con sus permisos y caducidad:
 * «Usuario», «Titular» o «Administrador (Moderación + Invitaciones · hasta 2026-12-27)».
 */
import type { PermisoAdmin, RolUsuario } from "@/datos/tipos";
import { useTexto } from "@/i18n/proveedor";

export function useTextoRol() {
  const t = useTexto();
  return (rol: RolUsuario, permisos: PermisoAdmin[], caducaRol: string | null): string => {
    if (rol === "owner") return t("roleOwner");
    if (rol === "user") return t("roleUser");
    const lista = permisos
      .map((p) => t(p === "moderation" ? "permModShort" : "permInvShort"))
      .join(" + ");
    const hasta = caducaRol ? ` · ${t("permUntil", { d: caducaRol })}` : "";
    return `${t("roleAdminDeleg")} (${lista}${hasta})`;
  };
}
