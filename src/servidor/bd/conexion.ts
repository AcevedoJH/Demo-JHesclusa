/**
 * Connection to PostgreSQL (the real one, with the `pg` package). Returns the Drizzle database and a
 * function to close the connections (when shutting the server down or finishing a script).
 *
 * Tests do NOT use this file: they use PGlite (see `src/pruebas/servidor/bdPrueba.ts`).
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as esquema from "./esquema";
import { migrarPostgres } from "./migrar";
import type { Bd } from "./tipos";

export function conectar(urlConexion: string): {
  bd: Bd;
  /** Applies the pending migrations (safe to repeat: whatever is already applied is skipped). */
  migrar: () => Promise<void>;
  cerrar: () => Promise<void>;
} {
  const pool = new Pool({ connectionString: urlConexion, max: 10 });
  const bd = drizzle(pool, { schema: esquema });
  return { bd, migrar: () => migrarPostgres(bd), cerrar: () => pool.end() };
}
