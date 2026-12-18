// People with the session already open for the administration screen tests (without going through sign-in).
import type { Usuario } from "@/datos/tipos";

export const TITULAR_PRUEBA: Usuario = {
  correo: "titular@ejemplo.com",
  nombre: "Titular",
  rol: "owner",
  permisos: [
    "users_view",
    "users_manage",
    "moderation_view",
    "moderation_manage",
    "invitations_send",
    "invitations_manage",
  ],
};

/** A delegated administrator with exactly these permissions. */
export const delegadoPrueba = (permisos: Usuario["permisos"]): Usuario => ({
  correo: "delegado@ejemplo.com",
  nombre: "Delegado",
  rol: "admin",
  permisos,
});
