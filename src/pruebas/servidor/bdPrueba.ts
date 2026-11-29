/**
 * Base de datos para las PRUEBAS: PGlite = PostgreSQL real compilado a WebAssembly, en memoria.
 * Mismo SQL y mismas migraciones que en producción, sin instalar nada ni usar Docker (ADR-027).
 */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as esquema from "@/servidor/bd/esquema";
import { CARPETA_MIGRACIONES } from "@/servidor/bd/migrar";
import type { Bd } from "@/servidor/bd/tipos";

/** Crea una base vacía con todas las migraciones aplicadas. Cada llamada es una base NUEVA e independiente. */
export async function crearBdPrueba(): Promise<{ bd: Bd; cerrar: () => Promise<void> }> {
  const cliente = new PGlite();
  const bd = drizzle(cliente, { schema: esquema });
  await migrate(bd, { migrationsFolder: CARPETA_MIGRACIONES });
  return { bd: bd as unknown as Bd, cerrar: () => cliente.close() };
}
