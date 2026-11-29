/**
 * Arranque del servidor: crea UNA vez (y reutiliza) la configuración, la conexión a PostgreSQL, las
 * migraciones y el módulo de acceso. Las rutas de la API lo piden con `obtenerServidor()`.
 *
 * Si falta algo (configuración, secreto, base de datos), falla con un error claro en el PRIMER
 * acceso; en el siguiente intento vuelve a probar (por si ya se arregló).
 */
import { createHmac } from "node:crypto";
import { crearAuth } from "./auth/auth";
import { conectar } from "./bd/conexion";
import { leerConfiguracion } from "./configuracion";
import type { Servidor } from "./http/contexto";
import { Limitador } from "./http/limitador";
import { ProveedorSecretosEntorno } from "./secretos/proveedorEntorno";

let promesa: Promise<Servidor> | null = null;

async function crear(): Promise<Servidor> {
  const config = leerConfiguracion();
  const secreto = await new ProveedorSecretosEntorno().obtener("BETTER_AUTH_SECRET");
  const { bd, migrar } = conectar(config.DATABASE_URL);
  await migrar();
  return {
    config,
    bd,
    auth: crearAuth({ bd, secreto, urlBase: config.APP_URL }),
    limitador: new Limitador(),
    // El token CSRF se firma con una clave DERIVADA: así no se reutiliza el secreto de sesiones tal cual.
    secretoCsrf: createHmac("sha256", secreto).update("jah:csrf:v1").digest("base64url"),
    origenPanel: new URL(config.APP_URL).origin,
    produccion: config.NODE_ENV === "production",
  };
}

export function obtenerServidor(): Promise<Servidor> {
  promesa ??= crear().catch((e) => {
    promesa = null; // se podrá volver a intentar
    throw e;
  });
  return promesa;
}
