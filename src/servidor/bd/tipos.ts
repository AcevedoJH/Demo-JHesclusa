/**
 * Common type of the database: it serves both real PostgreSQL (`pg`) and PGlite (tests, demo).
 * This way the business code does not know which of the two it uses.
 */
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as esquema from "./esquema";

export type Bd = PgDatabase<PgQueryResultHKT, typeof esquema>;
