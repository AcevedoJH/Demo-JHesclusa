/**
 * Comprueba que un build de producción con la API real NO contiene la fuente de ejemplo.
 * Uso: NEXT_PUBLIC_FUENTE_DATOS=http npx next build && node scripts/comprobar-sin-mock.mjs
 * Busca en .next/static las marcas de la fuente de ejemplo; si aparece alguna, falla.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const MARCAS = ["jah-sesion-demo"]; // clave de sesión que solo existe en la fuente de ejemplo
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
  for (const m of MARCAS) if (texto.includes(m)) fallos.push(`${f}: contiene «${m}»`);
}
if (fallos.length) {
  console.error(
    "✗ La fuente de ejemplo ha llegado al paquete de producción:\n" + fallos.join("\n"),
  );
  process.exit(1);
}
console.log("✓ El paquete del navegador no contiene la fuente de ejemplo.");
