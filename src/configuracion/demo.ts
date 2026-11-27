/**
 * Modo demo: muestra ayudas para probar la aplicación con datos de ejemplo
 * (enlaces de prueba, códigos de prueba, vista previa de avisos).
 * Se activa solo en desarrollo o si al compilar se define NEXT_PUBLIC_MODO_DEMO=1.
 * En producción real queda DESACTIVADO.
 */
export const MODO_DEMO =
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_MODO_DEMO === "1";
