/**
 * Tipo común de la base de datos: sirve tanto para PostgreSQL real (`pg`) como para PGlite (pruebas).
 * Así el código de negocio no sabe cuál de las dos usa.
 */
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as esquema from "./esquema";

export type Bd = PgDatabase<PgQueryResultHKT, typeof esquema>;
