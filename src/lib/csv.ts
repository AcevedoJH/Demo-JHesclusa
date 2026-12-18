/**
 * "Download my data" as CSV: the same content as the JSON, flattened into two columns
 * (`campo`, `valor`) to open it in a spreadsheet. Each loose value of the JSON is a row and its `campo` is the
 * path to it: `cuenta.correo`, `servidores[0].nombre`, `tokens[2].estado`…
 *
 * Two precautions:
 *  - Quotes: every field with a comma, quotes or line break goes between double quotes (RFC 4180).
 *  - Formula injection: a spreadsheet runs as a formula whatever starts with `=`, `+`, `-`, `@`, tab
 *    or carriage return; those values are written with an apostrophe in front, so they are seen as text.
 */

function celda(valor: string): string {
  const seguro = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
  return /[",\r\n]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
}

/** Walks the JSON and records a row for each loose value (empty objects and lists too, as `[]`/`{}`). */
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

/** Turns an object (that of "my data") into the text of a `campo,valor` CSV, with CRLF line breaks. */
export function aCsv(contenido: unknown): string {
  const filas: [string, string][] = [];
  aplanar(contenido, "", filas);
  return (
    [["campo", "valor"], ...filas].map(([c, v]) => `${celda(c!)},${celda(v!)}`).join("\r\n") +
    "\r\n"
  );
}
