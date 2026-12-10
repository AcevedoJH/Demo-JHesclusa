/**
 * Permisos de administrador delegado (BE-13, doc 20 §3.10).
 *
 * Qué hace cada función, en pocas palabras:
 *  - `permisosVigentes`: lo que puede hacer una persona AHORA (se llama en cada petición `/admin/*`; nada se
 *    guarda en la sesión, así que revocar o caducar surte efecto al instante).
 *  - `concederPermisos`: da (o cambia) los permisos; para cambiarlos revoca la concesión vigente y crea otra,
 *    porque la tabla es de solo añadir.
 *  - `revocarPermisos`: quita todo lo vigente a una persona.
 * Las reglas de negocio (2FA, titular intocable, fecha futura) las aplica quien llama (la ruta); aquí solo se
 * guarda y se lee, con la base de datos como última barrera (restricciones y disparador de la migración 0028).
 */
import { and, desc, eq, gt, isNull, or } from "drizzle-orm";
import { adminGrants } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

export const PERMISOS_ADMIN = ["moderation", "invitations"] as const;
export type PermisoAdmin = (typeof PERMISOS_ADMIN)[number];

export const esPermisoAdmin = (x: unknown): x is PermisoAdmin =>
  typeof x === "string" && (PERMISOS_ADMIN as readonly string[]).includes(x);

type Fila = typeof adminGrants.$inferSelect;

/** Condición SQL de «vigente»: no revocada y (sin caducidad o caducidad futura). */
const vigente = (ahora: Date) =>
  and(
    isNull(adminGrants.revocadaEn),
    or(isNull(adminGrants.caducaEn), gt(adminGrants.caducaEn, ahora)),
  );

/** Concesiones vigentes de una persona (normalmente una, pero se admiten varias por si algún día se solapan). */
export async function concesionesVigentes(
  bd: Bd,
  userId: string,
  ahora: Date = new Date(),
): Promise<Fila[]> {
  return bd
    .select()
    .from(adminGrants)
    .where(and(eq(adminGrants.userId, userId), vigente(ahora)))
    .orderBy(desc(adminGrants.concedidaEn));
}

/** Unión de los permisos vigentes de la persona (vacío si no es delegada, si caducó o si se le revocó). */
export async function permisosVigentes(
  bd: Bd,
  userId: string,
  ahora: Date = new Date(),
): Promise<PermisoAdmin[]> {
  const filas = await concesionesVigentes(bd, userId, ahora);
  const unidos = new Set<PermisoAdmin>();
  for (const f of filas) for (const p of f.permisos) if (esPermisoAdmin(p)) unidos.add(p);
  return PERMISOS_ADMIN.filter((p) => unidos.has(p));
}

export interface EntradaConcesion {
  userId: string;
  permisos: PermisoAdmin[];
  /** Quien concede (id del titular). */
  por: string;
  caducaEn: Date | null;
  nota?: string | null;
  ahora?: Date;
}

/** Revoca todo lo vigente de la persona; devuelve cuántas concesiones cerró. */
export async function revocarPermisos(
  bd: Bd,
  userId: string,
  por: string,
  ahora: Date = new Date(),
): Promise<number> {
  const cerradas = await bd
    .update(adminGrants)
    .set({ revocadaEn: ahora, revocadaPor: por })
    .where(and(eq(adminGrants.userId, userId), vigente(ahora)))
    .returning({ id: adminGrants.id });
  return cerradas.length;
}

/**
 * Da permisos a una persona: cierra lo vigente y crea la nueva concesión. Llamar DENTRO de una transacción
 * (con la fila de la persona bloqueada) para que no queden dos concesiones a medias.
 */
export async function concederPermisos(bd: Bd, e: EntradaConcesion): Promise<Fila> {
  const ahora = e.ahora ?? new Date();
  const unicos = PERMISOS_ADMIN.filter((p) => e.permisos.includes(p));
  await revocarPermisos(bd, e.userId, e.por, ahora);
  const [fila] = await bd
    .insert(adminGrants)
    .values({
      userId: e.userId,
      permisos: unicos,
      concedidaPor: e.por,
      concedidaEn: ahora,
      caducaEn: e.caducaEn,
      nota: e.nota ?? null,
    })
    .returning();
  return fila;
}
