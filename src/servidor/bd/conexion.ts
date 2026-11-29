/**
 * Conexión a PostgreSQL (la real, con el paquete `pg`). Devuelve la base de datos de Drizzle y una
 * función para cerrar las conexiones (al apagar el servidor o al terminar un script).
 *
 * Las pruebas NO usan este archivo: usan PGlite (ver `src/pruebas/servidor/bdPrueba.ts`).
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as esquema from "./esquema";
import { migrarPostgres } from "./migrar";
import type { Bd } from "./tipos";

export function conectar(urlConexion: string): {
  bd: Bd;
  /** Aplica las migraciones pendientes (seguro repetirlo: lo ya aplicado se salta). */
  migrar: () => Promise<void>;
  cerrar: () => Promise<void>;
} {
  const pool = new Pool({ connectionString: urlConexion, max: 10 });
  const bd = drizzle(pool, { schema: esquema });
  return { bd, migrar: () => migrarPostgres(bd), cerrar: () => pool.end() };
}
