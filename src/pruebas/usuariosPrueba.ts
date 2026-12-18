// Personas con la sesión ya abierta para las pruebas de pantallas de administración (sin pasar por el acceso).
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

/** Un administrador delegado con exactamente estos permisos. */
export const delegadoPrueba = (permisos: Usuario["permisos"]): Usuario => ({
  correo: "delegado@ejemplo.com",
  nombre: "Delegado",
  rol: "admin",
  permisos,
});
