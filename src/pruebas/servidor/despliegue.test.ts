// @vitest-environment node
// Red de seguridad del despliegue: no se puede «aflojar» sin querer lo que protege el servidor
// (puertos, usuario, sistema de archivos, secretos). Comprueba el TEXTO de Dockerfile y docker-compose.yml.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const leer = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const compose = leer("docker-compose.yml");
const dockerfile = leer("Dockerfile");

/** Trozo del compose que corresponde a un servicio (hasta el siguiente de primer nivel). */
function servicio(nombre: string): string {
  const inicio = compose.indexOf(`\n  ${nombre}:\n`);
  const resto = compose.slice(inicio + 1);
  const fin = resto.search(/\n {2}[a-z_]+:\n|\n[a-z]+:\n/);
  return fin === -1 ? resto : resto.slice(0, fin);
}

describe("docker-compose.yml", () => {
  it("el panel solo se publica en 127.0.0.1 y la base de datos no se publica", () => {
    const panel = servicio("panel");
    const puertos = [...panel.matchAll(/^\s+- "([^"]*:[^"]*)"$/gm)]
      .map((m) => m[1])
      .filter((p) => /\d$/.test(p));
    expect(puertos.length).toBeGreaterThan(0);
    for (const p of puertos) expect(p.startsWith("127.0.0.1:"), p).toBe(true);
    expect(servicio("db")).not.toMatch(/^\s+ports:/m);
    expect(compose).not.toMatch(/0\.0\.0\.0/);
  });

  it("los dos contenedores van endurecidos: sistema de archivos de solo lectura, sin capacidades extra ni privilegios nuevos", () => {
    for (const s of ["db", "panel"]) {
      const t = servicio(s);
      expect(t, s).toMatch(/read_only: true/);
      expect(t, s).toMatch(/no-new-privileges:true/);
      expect(t, s).toMatch(/cap_drop:\s*\n\s+- ALL/);
      expect(t, s).toMatch(/mem_limit:/);
      expect(t, s).toMatch(/pids_limit:/);
      expect(t, s).not.toMatch(/privileged:/);
    }
    expect(servicio("panel")).toMatch(/user: "node"/);
  });

  it("los secretos llegan como ficheros (secretos de Docker), nunca como valores en el entorno", () => {
    const panel = servicio("panel");
    for (const f of ["DATABASE_URL_FILE", "ENCRYPTION_KEY_FILE", "BETTER_AUTH_SECRET_FILE"]) {
      expect(panel).toContain(`${f}: /run/secrets/`);
    }
    // Ninguna de esas variables aparece con valor directo.
    expect(panel).not.toMatch(/^\s+(DATABASE_URL|ENCRYPTION_KEY|BETTER_AUTH_SECRET):/m);
    expect(servicio("db")).toContain("POSTGRES_PASSWORD_FILE");
    expect(compose).toMatch(/file: \.\/secretos\/database_url\.txt/);
  });

  it("la base de datos está en una red interna (sin salida a Internet)", () => {
    expect(compose).toMatch(/interna:\s*\n\s+internal: true/);
  });
});

describe("Dockerfile", () => {
  it("compila con la API real y comprueba que la fuente de ejemplo no llega a producción", () => {
    expect(dockerfile).toMatch(/npm run check:sin-mock/);
  });

  it("instala sin ejecutar scripts de dependencias, deja solo producción y no corre como root", () => {
    expect(dockerfile).toMatch(/npm ci --ignore-scripts/);
    expect(dockerfile).toMatch(/npm prune --omit=dev/);
    expect(dockerfile).toMatch(/USER node/);
  });

  it("no copia secretos ni archivos de entorno a la imagen", () => {
    expect(dockerfile).not.toMatch(/secretos|\.env/);
    const ignore = leer(".dockerignore");
    for (const f of ["secretos", ".env", ".git", "node_modules"]) expect(ignore).toContain(f);
  });
});
