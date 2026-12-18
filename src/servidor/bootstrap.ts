/**
 * Arranque COMÚN de lo que necesitan tanto el servidor web como los scripts de administración
 * (siembra del titular y de servidores): configuración, conexión a PostgreSQL con las migraciones al
 * día y la bóveda de cifrado lista. Así los dos usan exactamente lo mismo.
 */
import { almacenClaveDatosBd } from "./bd/almacenClaveDatos";
import { conectar } from "./bd/conexion";
import type { Bd } from "./bd/tipos";
import { leerConfiguracion, type Configuracion } from "./configuracion";
import { Boveda } from "./secretos/boveda";
import { esModoDemo, exigirDireccionLocal } from "./demo/modo";
import { ProveedorSecretosEntorno } from "./secretos/proveedorEntorno";

/** Same shape as `conectar()`: in demo mode the migrations are applied while connecting. */
async function conectarBdDemo(env: Record<string, string | undefined>) {
  const { conectarDemo } = await import("./demo/bd");
  const { bd, cerrar } = await conectarDemo(env);
  return { bd, migrar: async () => {}, cerrar };
}

export interface Base {
  config: Configuracion;
  proveedor: ProveedorSecretosEntorno;
  bd: Bd;
  boveda: Boveda;
  /** Cierra las conexiones a la base de datos (los scripts lo llaman al terminar). */
  cerrar: () => Promise<void>;
}

export async function iniciarBase(
  env: Record<string, string | undefined> = process.env,
): Promise<Base> {
  const config = leerConfiguracion(env);
  const proveedor = new ProveedorSecretosEntorno(env);
  // Demo mode (explicit variable only): embedded PGlite instead of PostgreSQL. See `demo/modo.ts`.
  const demo = esModoDemo(env);
  if (demo) exigirDireccionLocal(config.APP_URL);
  const { bd, migrar, cerrar } = demo ? await conectarBdDemo(env) : conectar(config.DATABASE_URL);
  try {
    await migrar();
    // Bóveda: carga (o crea la primera vez) la clave de datos y la mantiene solo en memoria.
    const boveda = new Boveda(proveedor, almacenClaveDatosBd(bd));
    await boveda.iniciar();
    return { config, proveedor, bd, boveda, cerrar };
  } catch (e) {
    await cerrar();
    throw e;
  }
}
