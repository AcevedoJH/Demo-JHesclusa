/**
 * `npm run demo`: starts the REAL server in local demo mode (embedded database + sample data + local mailbox).
 *
 *  1. Creates `.demo-data/` (git-ignored) with fresh random secrets the first time.
 *  2. Compiles the app once (against the real API, not the browser-only sample source).
 *  3. Starts it on http://localhost:3000 (change it with PORT=…).
 *
 * To reset the demo, stop it and delete `.demo-data/`. `npm run demo -- --rebuild` forces a new compilation.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const carpeta = ".demo-data";
const puerto = process.env.PORT || "3000";
mkdirSync(carpeta, { recursive: true });

// Secrets of the demo: random, created once, kept next to the data (the encrypted data key needs the same one).
const ficheroSecretos = join(carpeta, "secretos.json");
if (!existsSync(ficheroSecretos)) {
  writeFileSync(
    ficheroSecretos,
    JSON.stringify({
      ENCRYPTION_KEY: randomBytes(32).toString("base64"),
      BETTER_AUTH_SECRET: randomBytes(48).toString("base64url"),
    }),
    { mode: 0o600 },
  );
}
const secretos = JSON.parse(readFileSync(ficheroSecretos, "utf8"));

const entorno = {
  ...process.env,
  ...secretos,
  JHESCLUSA_DEMO: "1",
  DATABASE_URL: "pglite", // placeholder: the demo uses the embedded database in `.demo-data/bd`
  APP_URL: `http://localhost:${puerto}`,
  NEXT_PUBLIC_FUENTE_DATOS: "http",
  NEXT_PUBLIC_DEMO_LOCAL: "1",
  NEXT_TELEMETRY_DISABLED: "1",
};

const marca = join(".next", "demo-compilado");
if (process.argv.includes("--rebuild") || !existsSync(marca)) {
  console.log("Compiling the app (first run only, a few minutes)…");
  const r = spawnSync("npx", ["next", "build"], { stdio: "inherit", env: entorno });
  if (r.status !== 0) process.exit(r.status ?? 1);
  writeFileSync(marca, new Date().toISOString());
}

console.log(`\nDemo on http://localhost:${puerto} — sample accounts and mailbox: /dev/correos\n`);
const servidor = spawn("npx", ["next", "start", "-p", puerto], { stdio: "inherit", env: entorno });
for (const senal of ["SIGINT", "SIGTERM"]) process.on(senal, () => servidor.kill(senal));
servidor.on("exit", (codigo) => process.exit(codigo ?? 0));
