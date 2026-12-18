/**
 * Downloads an object as a JSON file in the browser (without going through any server).
 * It is used for "Download my data" and "Export my declarations" (right of access, GDPR art. 15/20).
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

/**
 * Downloads a CSV text. It carries the UTF-8 BOM mark at the start so Excel respects accents and the "ñ".
 */
export function descargarCsv(nombreArchivo: string, texto: string): void {
  const blob = new Blob(["﻿", texto], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}
