/**
 * Database of the demo: PGlite (PostgreSQL compiled to WebAssembly) persisted in a local folder. Same SQL and same
 * migrations as production; deleting the folder resets the demo. Loaded with a dynamic `import()` so it never
 * runs (nor is it even loaded) outside demo mode.
 */
import { join } from "node:path";
import { carpetaDatosDemo } from "./modo";
import type { Bd } from "../bd/tipos";
import { CARPETA_MIGRACIONES } from "../bd/migrar";

export async function conectarDemo(
  env: Record<string, string | undefined> = process.env,
): Promise<{ bd: Bd; cerrar: () => Promise<void> }> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const esquema = await import("../bd/esquema");
  const cliente = new PGlite(join(carpetaDatosDemo(env), "bd"));
  const bd = drizzle(cliente, { schema: esquema });
  await migrate(bd, { migrationsFolder: CARPETA_MIGRACIONES });
  return { bd: bd as unknown as Bd, cerrar: () => cliente.close() };
}
