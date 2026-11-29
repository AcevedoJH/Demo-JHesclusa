/**
 * Guarda la clave de datos envuelta (ver `secretos/boveda.ts`) en la tabla `claves_datos`.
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
      // «ON CONFLICT DO NOTHING»: si otro proceso se adelantó, no se pisa su clave…
      await bd
        .insert(clavesDatos)
        .values({ id: ID, claveEnvuelta: envuelta })
        .onConflictDoNothing();
      // …y se devuelve la que haya quedado guardada (la de quien llegó primero).
      const filas = await bd.select().from(clavesDatos).where(eq(clavesDatos.id, ID));
      return filas[0]!.claveEnvuelta;
    },
    async reemplazar(envuelta) {
      await bd.update(clavesDatos).set({ claveEnvuelta: envuelta }).where(eq(clavesDatos.id, ID));
    },
  };
}
