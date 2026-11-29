/**
 * Conexión a PostgreSQL (la real, con el paquete `pg`). Devuelve la base de datos de Drizzle y una
 * función para cerrar las conexiones (al apagar el servidor o al terminar un script).
 *
 * Las pruebas NO usan este archivo: usan PGlite (ver `src/pruebas/servidor/bdPrueba.ts`).
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as esquema from "./esquema";
import type { Bd } from "./tipos";

export function conectar(urlConexion: string): { bd: Bd; cerrar: () => Promise<void> } {
  const pool = new Pool({ connectionString: urlConexion, max: 10 });
  return { bd: drizzle(pool, { schema: esquema }), cerrar: () => pool.end() };
}
