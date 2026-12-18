/**
 * Checks that a production build with the real API does NOT contain the sample source.
 * Usage: NEXT_PUBLIC_FUENTE_DATOS=http npx next build && node scripts/comprobar-sin-mock.mjs
 * Looks in .next/static for the sample source's markers; if any appears, it fails.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const MARCAS = ["jah-sesion-demo"]; // session key that only exists in the sample source
const raiz = ".next/static";

function* archivos(dir) {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n);
    if (statSync(ruta).isDirectory()) yield* archivos(ruta);
    else if (ruta.endsWith(".js")) yield ruta;
  }
}

const fallos = [];
for (const f of archivos(raiz)) {
  const texto = readFileSync(f, "utf8");
  for (const m of MARCAS) if (texto.includes(m)) fallos.push(`${f}: contains «${m}»`);
}
if (fallos.length) {
  console.error("✗ The sample source reached the production bundle:\n" + fallos.join("\n"));
  process.exit(1);
}
console.log("✓ El paquete del navegador no contiene la fuente de ejemplo.");
