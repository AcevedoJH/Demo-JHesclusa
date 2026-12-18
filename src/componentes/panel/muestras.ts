/**
 * Fill colours of thumbnails and the preview. They are ONLY a placeholder of the sample
 * data source: the real panel shows the media from its URL (it does not download it).
 */
export const GRADIENTES = [
  "linear-gradient(135deg,#ff9966,#ff5e62)",
  "linear-gradient(135deg,#43cea2,#185a9d)",
  "linear-gradient(135deg,#8e2de2,#4a00e0)",
  "linear-gradient(135deg,#f7971e,#ffd200)",
  "linear-gradient(135deg,#00b4db,#0083b0)",
] as const;

/** A publication's gradient (the first one if it has no colour assigned). */
export function gradienteDe(indice: number | undefined): string {
  return GRADIENTES[(indice ?? 0) % GRADIENTES.length] ?? GRADIENTES[0];
}
