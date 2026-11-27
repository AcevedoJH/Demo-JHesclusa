/**
 * Datos de ejemplo para el modo demo y las pruebas. NADA de esto es real:
 * es una invitación ficticia para recorrer el registro sin servidor.
 */
export const INVITACION_DEMO = {
  token: "demo-token",
  codigo: "JAH-7K4Q-9M2X",
  correo: "invitada@ejemplo.com",
} as const;

/** Intentos de código permitidos por invitación antes de bloquearla (doc 23 §2.3). */
export const INTENTOS_MAXIMOS = 5;

/** Pausa artificial de la fuente de ejemplo, para ver los estados de «cargando». */
export const LATENCIA_MS = 250;
