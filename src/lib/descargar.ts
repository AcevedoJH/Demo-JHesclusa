/**
 * Descarga un objeto como archivo JSON en el navegador (sin pasar por ningún servidor).
 * Se usa para «Descargar mis datos» y «Exportar mis declaraciones» (derecho de acceso, RGPD art. 15/20).
 */
export function descargarJson(nombreArchivo: string, contenido: unknown): void {
  const blob = new Blob([JSON.stringify(contenido, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}
