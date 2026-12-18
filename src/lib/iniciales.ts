/**
 * Initials for the avatar: up to two letters, the first of the first two words of the name
 * ("Ana López" → "AL", "javier" → "J"). They are walked with `Array.from` so as not to split letters taking two units
 * (emojis, some alphabets). With no name it returns "?".
 */
export function iniciales(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  const letras = palabras
    .slice(0, 2)
    .map((p) => Array.from(p)[0] ?? "")
    .join("");
  return letras === "" ? "?" : letras.toLocaleUpperCase();
}
