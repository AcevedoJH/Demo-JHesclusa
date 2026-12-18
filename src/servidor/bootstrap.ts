/**
 * COMMON startup of what both the web server and the administration scripts need
 * (seeding of the owner and of servers): configuration, PostgreSQL connection with the migrations up
 * to date and the encryption vault ready. This way both use exactly the same thing.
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
  /** Closes the database connections (scripts call it when they finish). */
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
    // Vault: loads (or creates the first time) the data key and keeps it in memory only.
    const boveda = new Boveda(proveedor, almacenClaveDatosBd(bd));
    await boveda.iniciar();
    return { config, proveedor, bd, boveda, cerrar };
  } catch (e) {
    await cerrar();
    throw e;
  }
}
