/**
 * Applies the migrations (SQL files in the `drizzle/` folder) that have not been applied yet.
 * It is safe to run it at every startup: whatever is already applied is skipped (Drizzle records it in its table
 * `__drizzle_migrations`).
 */
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

/** Path of the migrations, relative to the project root (from where the server runs). */
export const CARPETA_MIGRACIONES = "./drizzle";

export async function migrarPostgres(bd: NodePgDatabase<Record<string, unknown>>): Promise<void> {
  await migrate(bd, { migrationsFolder: CARPETA_MIGRACIONES });
}
