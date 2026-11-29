/**
 * Aplica las migraciones (archivos SQL de la carpeta `drizzle/`) que aún no se hayan aplicado.
 * Es seguro ejecutarlo siempre al arrancar: lo ya aplicado se salta (Drizzle lo apunta en su tabla
 * `__drizzle_migrations`).
 */
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

/** Ruta de las migraciones, relativa a la raíz del proyecto (desde donde se ejecuta el servidor). */
export const CARPETA_MIGRACIONES = "./drizzle";

export async function migrarPostgres(bd: NodePgDatabase<Record<string, unknown>>): Promise<void> {
  await migrate(bd, { migrationsFolder: CARPETA_MIGRACIONES });
}
