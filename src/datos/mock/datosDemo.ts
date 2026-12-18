/**
 * Sample data for demo mode and tests. NONE of this is real:
 * it is a fictitious invitation to walk through sign-up without a server.
 */
export const INVITACION_DEMO = {
  token: "demo-token",
  codigo: "JAH-7K4Q-9M2X",
  correo: "invitada@ejemplo.com",
  /** Email verification link (`/verify-email?t=`) that demo mode accepts as valid. */
  tokenVerificacion: "demo-verificacion",
  /** Password recovery link (`/reset-password?t=`) that demo mode accepts as valid. */
  tokenRecuperacion: "demo-recuperacion",
  /** Email-change links (`/confirm-email-change?t=` and `/revert-email-change?t=`) that demo mode accepts as valid. */
  tokenCambioCorreo: "demo-cambio-correo",
  tokenRevertirCorreo: "demo-revertir-correo",
  /** Recovery-email confirmation link (`/confirm-recovery-email?t=`). */
  tokenCorreoRecuperacion: "demo-correo-recuperacion",
} as const;

/** Code attempts allowed per invitation before blocking it. */
export const INTENTOS_MAXIMOS = 5;

/** Artificial pause of the sample source, to see the "loading" states. */
export const LATENCIA_MS = 250;
