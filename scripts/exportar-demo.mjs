// Builds the public demo as a STATIC site in `out/` (`npm run build:estatica`): plain files, with no server.
//
// A static export does not allow server routes, so the build is done on a temporary copy (`.demo-estatica/`) from which
// they are removed. The repository is not modified and a normal build is the same as always.
import { execFileSync } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const raiz = path.resolve(import.meta.dirname, "..");
const copia = path.join(raiz, ".demo-estatica");
const en = (...p) => path.join(copia, ...p);
const entorno = {
  ...process.env,
  NEXT_PUBLIC_DEMO_PUBLICA: "1",
  NEXT_PUBLIC_MODO_DEMO: "1",
  NEXT_PUBLIC_DEMO_ESTATICA: "1",
};

rmSync(copia, { recursive: true, force: true });
rmSync(path.join(raiz, "out"), { recursive: true, force: true });
mkdirSync(copia);
for (const f of ["src", "public", "scripts", "next.config.mjs", "tsconfig.json", "package.json"])
  cpSync(path.join(raiz, f), en(f), { recursive: true });

// Server routes (the demo uses sample data in the browser) and the tests that import them.
for (const f of ["src/app/api", "src/app/mcp", "src/app/dev", "src/pruebas"])
  rmSync(en(f), { recursive: true, force: true });

// Pages that need something extra to be generated in advance.
const parametros = (importa, desde, clave, lista) =>
  `\nimport { ${importa} } from "${desde}";\n\nexport function generateStaticParams() {\n  return ${lista}.map((${clave}) => ({ ${clave} }));\n}\n`;
appendFileSync(
  en("src/app/(panel)/section/[categoria]/page.tsx"),
  parametros("CATEGORIAS_SERVIDOR", "@/lib/categoriasServidor", "categoria", "CATEGORIAS_SERVIDOR"),
);
appendFileSync(
  en("src/app/(panel)/servers/[id]/page.tsx"),
  parametros("IDS_DE_EJEMPLO", "@/lib/rutaServidor", "id", "IDS_DE_EJEMPLO"),
);
for (const f of ["src/app/robots.ts", "src/app/manifest.ts"])
  appendFileSync(en(f), '\nexport const dynamic = "force-static";\n');
mkdirSync(en("src/app/(panel)/servers/view"));
cpSync(en("scripts/estatica/ver-servidor.tsx"), en("src/app/(panel)/servers/view/page.tsx"));

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const ejecutar = (args) =>
  execFileSync(process.execPath, args, { cwd: copia, env: entorno, stdio: "inherit" });
ejecutar([next, "build"]);
// Fails the build if any administration screen has ended up in what would be published.
ejecutar(["scripts/comprobar-demo-publica.mjs"]);

cpSync(en("out"), path.join(raiz, "out"), { recursive: true });

// The security headers of `next.config.mjs`, in the file that Cloudflare reads for static sites.
process.env.NODE_ENV = "production";
const { default: config } = await import("../next.config.mjs");
const [{ headers }] = await config.headers();
writeFileSync(
  path.join(raiz, "out", "_headers"),
  ["/*", ...headers.map((h) => `  ${h.key}: ${h.value}`)].join("\n") + "\n",
);

rmSync(copia, { recursive: true, force: true });
console.log("\n✓ Static demo ready in out/");
