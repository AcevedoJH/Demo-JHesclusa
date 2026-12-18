/**
 * Database for TESTS: PGlite = real PostgreSQL compiled to WebAssembly, in memory.
 * Same SQL and same migrations as in production, without installing anything or using Docker.
 */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as esquema from "@/servidor/bd/esquema";
import { CARPETA_MIGRACIONES } from "@/servidor/bd/migrar";
import type { Bd } from "@/servidor/bd/tipos";

/** Creates an empty database with all migrations applied. Each call is a NEW, independent database. */
export async function crearBdPrueba(): Promise<{ bd: Bd; cerrar: () => Promise<void> }> {
  const cliente = new PGlite();
  const bd = drizzle(cliente, { schema: esquema });
  await migrate(bd, { migrationsFolder: CARPETA_MIGRACIONES });
  return { bd: bd as unknown as Bd, cerrar: () => cliente.close() };
}
