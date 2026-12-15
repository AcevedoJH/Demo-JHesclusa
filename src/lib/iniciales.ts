/**
 * Iniciales para el avatar (punto 12): hasta dos letras, la primera de las dos primeras palabras del nombre
 * («Ana López» → «AL», «javier» → «J»). Se recorren con `Array.from` para no partir letras que ocupan dos unidades
 * (emojis, algunos alfabetos). Sin nombre devuelve «?».
 */
export function iniciales(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  const letras = palabras
    .slice(0, 2)
    .map((p) => Array.from(p)[0] ?? "")
    .join("");
  return letras === "" ? "?" : letras.toLocaleUpperCase();
}
