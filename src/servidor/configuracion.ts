/**
 * Configuración NO secreta del servidor, leída de variables de entorno y validada con Zod.
 *
 * Los SECRETOS (claves, tokens) no pasan por aquí: se piden siempre al `ProveedorSecretos`
 * (ver `secretos/proveedor.ts`), para poder cambiar de dónde salen sin tocar el resto del código.
 *
 * Regla de la carpeta (ADR-022): este archivo no importa nada de Next.js.
 */
import { z } from "zod";

const Esquema = z.object({
  /** Cadena de conexión de PostgreSQL, p. ej. postgres://usuario:clave@host:5432/base. */
  DATABASE_URL: z.string().min(1, "Falta DATABASE_URL"),
  /** Dirección pública del panel (se usa para cookies, enlaces y orígenes permitidos). */
  APP_URL: z.url().default("http://localhost:3000"),
  /** Entorno de ejecución. En producción se exigen más cosas (ver `leerConfiguracion`). */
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
  const r = Esquema.safeParse(env);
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
