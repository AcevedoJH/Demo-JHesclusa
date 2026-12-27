/**
 * Checks that the public demo build does NOT contain the administration screens.
 * Usage: npm run build:publica && node scripts/comprobar-demo-publica.mjs
 *
 * The markers are taken from the source itself: the text keys that ONLY the administration components use. Minified
 * code keeps them as quoted strings (`t("usrTitle")`), while the dictionaries declare them unquoted, so finding one in
 * quotes means that screen's code was published. It also works for screens added later.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function* archivos(dir, extension) {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n);
    if (statSync(ruta).isDirectory()) yield* archivos(ruta, extension);
    else if (extension.test(ruta)) yield ruta;
  }
}

const esDeAdmin = (f) =>
  f.startsWith("src/componentes/administracion/") && !f.endsWith("ProveedorModeracion.tsx");
const claves = (f) => [...readFileSync(f, "utf8").matchAll(/\bt\(\s*"(\w+)"/g)].map((m) => m[1]);

const fuentes = [...archivos("src", /\.tsx?$/)].filter((f) => !f.startsWith("src/pruebas/"));
const fuera = new Set(fuentes.filter((f) => !esDeAdmin(f)).flatMap(claves));
const marcas = [...new Set(fuentes.filter(esDeAdmin).flatMap(claves))].filter((c) => !fuera.has(c));
if (marcas.length < 20) {
  console.error(`✗ Only ${marcas.length} markers found: this check would prove nothing.`);
  process.exit(1);
}

const fallos = [];
for (const f of archivos(".next/static", /\.js$/)) {
  const texto = readFileSync(f, "utf8");
  const halladas = marcas.filter((m) => texto.includes(`("${m}"`));
  if (halladas.length) fallos.push(`${f}: ${halladas.slice(0, 5).join(", ")}`);
}
if (fallos.length) {
  console.error("✗ Administration code reached the public demo:\n" + fallos.join("\n"));
  process.exit(1);
}
console.log(
  `✓ The public demo carries no administration screens (${marcas.length} markers checked).`,
);
