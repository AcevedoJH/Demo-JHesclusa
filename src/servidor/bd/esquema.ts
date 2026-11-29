/**
 * Tablas de la base de datos del panel (PostgreSQL, Drizzle). Doc 04 §B.
 * Hito 1: solo lo imprescindible; se amplía con cada hito (cada cambio = una migración nueva).
 *
 * Regla del doc 04 §C: todas las tablas con datos de usuario llevan `propietario` (owner_id), y la
 * auditoría es de SOLO AÑADIR (una migración la protege con un disparador: no se puede editar ni borrar).
 */
import { jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * La clave de datos del cifrado de sobre, YA ENVUELTA con la clave maestra (ver `secretos/boveda.ts`).
 * Hay una sola fila (`id = 'principal'`).
 */
export const clavesDatos = pgTable("claves_datos", {
  id: text("id").primaryKey(),
  claveEnvuelta: text("clave_envuelta").notNull(),
  creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Auditoría de acciones humanas (quién, qué, cuándo, desde dónde). Doc 04 §B y doc 06.
 * NO guarda contenido (captions, medios): solo metadatos y referencias.
 */
export const auditoria = pgTable("auditoria", {
  id: uuid("id").primaryKey().defaultRandom(),
  cuando: timestamp("cuando", { withTimezone: true }).notNull().defaultNow(),
  /** A quién pertenece el dato afectado (id de usuario), si procede. */
  propietario: text("propietario"),
  /** Quién hizo la acción (id de usuario o `sistema`). */
  actor: text("actor").notNull(),
  /** Qué se hizo, en forma de código estable: `publicacion.aprobar`, `token.revocar`… */
  accion: text("accion").notNull(),
  /** Servidor MCP afectado (id), si procede. */
  servidor: text("servidor"),
  /** Referencia del elemento afectado (p. ej. id de la publicación en el MCP). */
  referencia: text("referencia"),
  /** Detalles NO sensibles (campo editado, versión…). Nunca secretos ni contenido. */
  detalles: jsonb("detalles").$type<Record<string, unknown>>(),
  ip: text("ip"),
});
