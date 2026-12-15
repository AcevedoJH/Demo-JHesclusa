/**
 * «Descargar mis datos» en CSV (punto 14, 2026-12-16): el mismo contenido que el JSON, aplanado en dos columnas
 * (`campo`, `valor`) para abrirlo en una hoja de cálculo. Cada valor suelto del JSON es una fila y su `campo` es la
 * ruta hasta él: `cuenta.correo`, `servidores[0].nombre`, `tokens[2].estado`…
 *
 * Dos precauciones:
 *  - Comillas: todo campo con coma, comillas o salto de línea va entre comillas dobles (RFC 4180).
 *  - Inyección de fórmulas: una hoja de cálculo ejecuta como fórmula lo que empiece por `=`, `+`, `-`, `@`, tabulador
 *    o retorno de carro; esos valores se escriben con un apóstrofo delante, y así se ven como texto.
 */

function celda(valor: string): string {
  const seguro = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
  return /[",\r\n]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
}

/** Recorre el JSON y apunta una fila por cada valor suelto (los objetos y listas vacíos también, como `[]`/`{}`). */
function aplanar(valor: unknown, ruta: string, filas: [string, string][]): void {
  if (Array.isArray(valor)) {
    if (valor.length === 0) filas.push([ruta, "[]"]);
    valor.forEach((v, i) => aplanar(v, `${ruta}[${i}]`, filas));
  } else if (valor !== null && typeof valor === "object") {
    const entradas = Object.entries(valor);
    if (entradas.length === 0) filas.push([ruta, "{}"]);
    for (const [k, v] of entradas) aplanar(v, ruta === "" ? k : `${ruta}.${k}`, filas);
  } else {
    filas.push([ruta, valor === null || valor === undefined ? "" : String(valor)]);
  }
}

/** Convierte un objeto (el de «mis datos») en el texto de un CSV `campo,valor`, con saltos de línea CRLF. */
export function aCsv(contenido: unknown): string {
  const filas: [string, string][] = [];
  aplanar(contenido, "", filas);
  return (
    [["campo", "valor"], ...filas].map(([c, v]) => `${celda(c!)},${celda(v!)}`).join("\r\n") +
    "\r\n"
  );
}
