/**
 * Copia un texto al portapapeles. Devuelve true si se pudo.
 * Usa la API moderna y, si el navegador la bloquea (p. ej. conexión no segura), un método antiguo.
 */
export async function copiarAlPortapapeles(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // Método de reserva: un campo de texto temporal y el comando «copiar».
    try {
      const area = document.createElement("textarea");
      area.value = texto;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
