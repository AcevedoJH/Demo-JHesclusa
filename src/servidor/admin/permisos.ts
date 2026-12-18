/**
 * Delegated administrator permissions.
 *
 * What each function does, in a few words:
 *  - `permisosVigentes`: what a person can do NOW (called on every `/admin/*` request; nothing is
 *    kept in the session, so revoking or expiring takes effect at once).
 *  - `concederPermisos`: grants (or changes) the permissions; to change them it revokes the current grant and creates another,
 *    because the table is append-only.
 *  - `revocarPermisos`: removes everything in force from a person.
 * The business rules (2FA, untouchable owner, future date) are applied by the caller (the route); here things are
 * only stored and read, with the database as the last barrier (constraints and trigger of migration 0028).
 */
import { and, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { adminGrants } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

/**
 * Permissions by AREA and LEVEL: in each area, a "low" level (view only / invite only) and a "high" one
 * (manage). "Manage" includes the low level (`expandirPermisos`). What is NEVER delegated, at any level:
 * blocking and deleting accounts, changing admin roles, seeing evasion data (IP and fingerprints) and touching other
 * admins or the owner. That is the owner's alone.
 */
export const PERMISOS_ADMIN = [
  "users_view",
  "users_manage",
  "moderation_view",
  "moderation_manage",
  "invitations_send",
  "invitations_manage",
] as const;
export type PermisoAdmin = (typeof PERMISOS_ADMIN)[number];

export const esPermisoAdmin = (x: unknown): x is PermisoAdmin =>
  typeof x === "string" && (PERMISOS_ADMIN as readonly string[]).includes(x);

/** Each high level implies the low one of its area. */
const IMPLICA: Partial<Record<PermisoAdmin, PermisoAdmin>> = {
  users_manage: "users_view",
  moderation_manage: "moderation_view",
  invitations_manage: "invitations_send",
};

/** Adds what is implicit ("manage" ⇒ the low level), without duplicates and in canonical order. */
export function expandirPermisos(permisos: readonly string[]): PermisoAdmin[] {
  const set = new Set<PermisoAdmin>();
  for (const p of permisos) {
    if (!esPermisoAdmin(p)) continue;
    set.add(p);
    const bajo = IMPLICA[p];
    if (bajo) set.add(bajo);
  }
  return PERMISOS_ADMIN.filter((p) => set.has(p));
}

type Fila = typeof adminGrants.$inferSelect;

/** SQL condition for "in force": not revoked and (no expiry or a future expiry). */
const vigente = (ahora: Date) =>
  and(
    isNull(adminGrants.revocadaEn),
    or(isNull(adminGrants.caducaEn), gt(adminGrants.caducaEn, ahora)),
  );

/** A person's current grants (normally one, but several are allowed in case they ever overlap). */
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

/** Union of the person's permissions in force (empty if they are not a delegate, if it expired or was revoked). */
export async function permisosVigentes(
  bd: Bd,
  userId: string,
  ahora: Date = new Date(),
): Promise<PermisoAdmin[]> {
  const filas = await concesionesVigentes(bd, userId, ahora);
  const unidos = new Set<PermisoAdmin>();
  for (const f of filas) for (const p of expandirPermisos(f.permisos)) unidos.add(p);
  return PERMISOS_ADMIN.filter((p) => unidos.has(p));
}

export interface EntradaConcesion {
  userId: string;
  permisos: PermisoAdmin[];
  /** Who grants (the owner's id). */
  por: string;
  caducaEn: Date | null;
  nota?: string | null;
  ahora?: Date;
}

/** Revokes everything in force for the person; returns how many grants it closed. */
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
 * Gives a person permissions: closes what is in force and creates the new grant. Call INSIDE a transaction
 * (with the person's row locked) so that no two half-finished grants are left.
 */
export async function concederPermisos(bd: Bd, e: EntradaConcesion): Promise<Fila> {
  const ahora = e.ahora ?? new Date();
  const unicos = expandirPermisos(e.permisos);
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

export interface ResumenPermisos {
  permisos: PermisoAdmin[];
  /** The furthest expiry among the grants in force (null if any of them does not expire). */
  caducaEn: Date | null;
}

/** Permissions in force for several people at once (lists): `id → summary`; whoever is not a delegate does not appear. */
export async function resumenesVigentes(
  bd: Bd,
  ids: string[],
  ahora: Date = new Date(),
): Promise<Map<string, ResumenPermisos>> {
  const salida = new Map<string, ResumenPermisos>();
  if (ids.length === 0) return salida;
  const filas = await bd
    .select()
    .from(adminGrants)
    .where(and(inArray(adminGrants.userId, ids), vigente(ahora)));
  for (const f of filas) {
    const previo = salida.get(f.userId);
    const permisos = new Set<string>([
      ...(previo?.permisos ?? []),
      ...expandirPermisos(f.permisos),
    ]);
    const caducaEn =
      previo === undefined
        ? f.caducaEn
        : previo.caducaEn === null || f.caducaEn === null
          ? null
          : previo.caducaEn > f.caducaEn
            ? previo.caducaEn
            : f.caducaEn;
    salida.set(f.userId, { permisos: PERMISOS_ADMIN.filter((p) => permisos.has(p)), caducaEn });
  }
  return salida;
}
