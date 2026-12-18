/**
 * Stores the wrapped data key (see `secretos/boveda.ts`) in the `claves_datos` table.
 */
import { eq } from "drizzle-orm";
import type { AlmacenClaveDatos } from "../secretos/boveda";
import { clavesDatos } from "./esquema";
import type { Bd } from "./tipos";

const ID = "principal";

export function almacenClaveDatosBd(bd: Bd): AlmacenClaveDatos {
  return {
    async leer() {
      const filas = await bd.select().from(clavesDatos).where(eq(clavesDatos.id, ID));
      return filas[0]?.claveEnvuelta ?? null;
    },
    async guardarSiNoExiste(envuelta) {
      // "ON CONFLICT DO NOTHING": if another process got there first, its key is not overwritten…
      await bd
        .insert(clavesDatos)
        .values({ id: ID, claveEnvuelta: envuelta })
        .onConflictDoNothing();
      // …and whichever one ended up stored is returned (that of whoever came first).
      const filas = await bd.select().from(clavesDatos).where(eq(clavesDatos.id, ID));
      return filas[0]!.claveEnvuelta;
    },
    async reemplazar(envuelta) {
      await bd.update(clavesDatos).set({ claveEnvuelta: envuelta }).where(eq(clavesDatos.id, ID));
    },
  };
}
