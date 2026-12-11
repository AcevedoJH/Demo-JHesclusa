/**
 * Datos de ejemplo para el modo demo y las pruebas. NADA de esto es real:
 * es una invitación ficticia para recorrer el registro sin servidor.
 */
export const INVITACION_DEMO = {
  token: "demo-token",
  codigo: "JAH-7K4Q-9M2X",
  correo: "invitada@ejemplo.com",
  /** Enlace de verificación del correo (`/verify-email?t=`) que da por bueno el modo demo. */
  tokenVerificacion: "demo-verificacion",
  /** Enlace de recuperación de contraseña (`/reset-password?t=`) que da por bueno el modo demo. */
  tokenRecuperacion: "demo-recuperacion",
  /** Enlaces del cambio de correo (`/confirm-email-change?t=` y `/revert-email-change?t=`) que da por buenos el modo demo. */
  tokenCambioCorreo: "demo-cambio-correo",
  tokenRevertirCorreo: "demo-revertir-correo",
  /** Enlace de confirmación del correo de recuperación (`/confirm-recovery-email?t=`). */
  tokenCorreoRecuperacion: "demo-correo-recuperacion",
} as const;

/** Intentos de código permitidos por invitación antes de bloquearla (doc 23 §2.3). */
export const INTENTOS_MAXIMOS = 5;

/** Pausa artificial de la fuente de ejemplo, para ver los estados de «cargando». */
export const LATENCIA_MS = 250;
