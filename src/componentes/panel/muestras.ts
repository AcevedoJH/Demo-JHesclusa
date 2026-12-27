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

/** Path of a URL (without query or fragment); if it is not a valid URL, the text as is. */
function rutaDe(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

/** Is the medium a video? A Reel always; a Story may be (told apart by the already validated extension). */
export function esMedioVideo(medio: { tipo: string; url: string }): boolean {
  return (
    medio.tipo === "REELS" || (medio.tipo === "STORIES" && /\.(mp4|mov)$/i.test(rutaDe(medio.url)))
  );
}
