/**
 * NON-secret server configuration, read from environment variables and validated with Zod.
 *
 * SECRETS (keys, tokens) do not go through here: they are always requested from the `ProveedorSecretos`
 * (see `secretos/proveedor.ts`), so where they come from can change without touching the rest of the code.
 *
 * Rule of the folder: this file imports nothing from Next.js.
 */
import { readFileSync } from "node:fs";
import { z } from "zod";

const Esquema = z.object({
  /** PostgreSQL connection string, e.g. postgres://user:password@host:5432/database. */
  DATABASE_URL: z.string().min(1, "Falta DATABASE_URL"),
  /** Public address of the panel (used for cookies, links and allowed origins). */
  APP_URL: z.url().default("http://localhost:3000"),
  /** Runtime environment. In production more things are required (see `leerConfiguracion`). */
  /**
   * Address of the notice Worker. If not defined, the panel does NOT send emails (`EnviadorSinProveedor`).
   * If defined, the `AVISOS_SIGNING_SECRET` secret is also needed.
   */
  AVISOS_WORKER_URL: z.url().optional(),
  /** `current` normally; `next` only during a rotation of the signing secret. */
  AVISOS_SIGNING_KEY_ID: z.enum(["current", "next"]).optional(),
  /**
   * Cloudflare Access on administration: `off` (default), `observar` (checks and only warns in the
   * logs) or `on` (requires the JWT: without it, 403). With `observar`/`on` the team domain and the AUD tag are needed.
   */
  ACCESS_MODO: z.enum(["off", "observar", "on"]).optional(),
  ACCESS_TEAM_DOMAIN: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]*\.cloudflareaccess\.com$/, "debe ser <equipo>.cloudflareaccess.com")
    .optional(),
  ACCESS_AUD: z
    .string()
    .regex(/^[0-9a-f]{64}$/, "debe ser la AUD tag: 64 caracteres hexadecimales")
    .optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type Configuracion = z.infer<typeof Esquema>;

/**
 * Reads and validates the configuration. If anything is missing or makes no sense, it throws a CLEAR error at startup
 * (better to fail at the start than halfway through a request).
 */
export function leerConfiguracion(
  env: Record<string, string | undefined> = process.env,
): Configuracion {
  // The connection string carries the database password: in production it is delivered as a "Docker secret"
  // (a file) with `DATABASE_URL_FILE`, so it does not appear in `docker inspect` nor in the environment.
  let entorno = env;
  if (!env.DATABASE_URL && env.DATABASE_URL_FILE) {
    let url: string;
    try {
      url = readFileSync(env.DATABASE_URL_FILE, "utf8").trim();
    } catch {
      throw new Error("Configuración no válida: no se pudo leer DATABASE_URL_FILE");
    }
    entorno = { ...env, DATABASE_URL: url };
  }
  // Docker Compose passes variables without a value as an empty string: here they mean "not defined".
  entorno = Object.fromEntries(
    Object.entries(entorno).filter(([k, v]) => !(k.startsWith("ACCESS_") && v === "")),
  );
  const r = Esquema.safeParse(entorno);
  if (!r.success) {
    const problemas = r.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`);
    throw new Error(`Configuración no válida: ${problemas.join("; ")}`);
  }
  // With Access on (or observing) both its values are needed: a typo must not leave the protection half-done.
  if (
    (r.data.ACCESS_MODO === "on" || r.data.ACCESS_MODO === "observar") &&
    (!r.data.ACCESS_TEAM_DOMAIN || !r.data.ACCESS_AUD)
  ) {
    throw new Error(
      "Configuración no válida: con ACCESS_MODO=on|observar hacen falta ACCESS_TEAM_DOMAIN y ACCESS_AUD",
    );
  }
  // In production the public address must be HTTPS (secure cookies require it).
  // (Exception: the local demo, which only runs on localhost and is checked in `demo/modo.ts`.)
  if (
    r.data.NODE_ENV === "production" &&
    env.JHESCLUSA_DEMO !== "1" &&
    !r.data.APP_URL.startsWith("https://")
  ) {
    throw new Error("Configuración no válida: en producción APP_URL debe empezar por https://");
  }
  return r.data;
}
