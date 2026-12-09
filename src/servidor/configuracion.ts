/**
 * Configuración NO secreta del servidor, leída de variables de entorno y validada con Zod.
 *
 * Los SECRETOS (claves, tokens) no pasan por aquí: se piden siempre al `ProveedorSecretos`
 * (ver `secretos/proveedor.ts`), para poder cambiar de dónde salen sin tocar el resto del código.
 *
 * Regla de la carpeta (ADR-022): este archivo no importa nada de Next.js.
 */
import { readFileSync } from "node:fs";
import { z } from "zod";

const Esquema = z.object({
  /** Cadena de conexión de PostgreSQL, p. ej. postgres://usuario:clave@host:5432/base. */
  DATABASE_URL: z.string().min(1, "Falta DATABASE_URL"),
  /** Dirección pública del panel (se usa para cookies, enlaces y orígenes permitidos). */
  APP_URL: z.url().default("http://localhost:3000"),
  /** Entorno de ejecución. En producción se exigen más cosas (ver `leerConfiguracion`). */
  /**
   * Dirección del Worker de avisos (doc 39). Si no se define, el panel NO envía correos (`EnviadorSinProveedor`).
   * Si se define, hace falta también el secreto `AVISOS_SIGNING_SECRET`.
   */
  AVISOS_WORKER_URL: z.url().optional(),
  /** `current` normalmente; `next` solo durante una rotación del secreto de firma (doc 39 §4). */
  AVISOS_SIGNING_KEY_ID: z.enum(["current", "next"]).optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type Configuracion = z.infer<typeof Esquema>;

/**
 * Lee y valida la configuración. Si algo falta o no tiene sentido, lanza un error CLARO al arrancar
 * (mejor fallar al empezar que a mitad de una petición).
 */
export function leerConfiguracion(
  env: Record<string, string | undefined> = process.env,
): Configuracion {
  // La cadena de conexión lleva la contraseña de la base de datos: en producción se entrega como «secreto
  // de Docker» (un fichero) con `DATABASE_URL_FILE`, para que no aparezca en `docker inspect` ni en el entorno.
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
  const r = Esquema.safeParse(entorno);
  if (!r.success) {
    const problemas = r.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`);
    throw new Error(`Configuración no válida: ${problemas.join("; ")}`);
  }
  // En producción la dirección pública debe ser HTTPS (las cookies seguras lo exigen).
  if (r.data.NODE_ENV === "production" && !r.data.APP_URL.startsWith("https://")) {
    throw new Error("Configuración no válida: en producción APP_URL debe empezar por https://");
  }
  return r.data;
}
