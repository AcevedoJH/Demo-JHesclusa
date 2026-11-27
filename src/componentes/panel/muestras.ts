/**
 * Colores de relleno de las miniaturas y la vista previa. SOLO son un marcador de posición de la
 * fuente de datos de ejemplo: el panel real muestra el medio desde su URL (no lo descarga; doc 02).
 */
export const GRADIENTES = [
  "linear-gradient(135deg,#ff9966,#ff5e62)",
  "linear-gradient(135deg,#43cea2,#185a9d)",
  "linear-gradient(135deg,#8e2de2,#4a00e0)",
  "linear-gradient(135deg,#f7971e,#ffd200)",
  "linear-gradient(135deg,#00b4db,#0083b0)",
] as const;

/** Degradado de una publicación (el primero si no tiene color asignado). */
export function gradienteDe(indice: number | undefined): string {
  return GRADIENTES[(indice ?? 0) % GRADIENTES.length] ?? GRADIENTES[0];
}
