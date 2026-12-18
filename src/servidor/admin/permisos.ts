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
import { and, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { adminGrants } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

/**
 * Permisos por ÁREA y NIVEL (18/12/2026): en cada área, un nivel «bajo» (solo ver / solo invitar) y uno «alto»
 * (gestionar). «Gestionar» incluye el nivel bajo (`expandirPermisos`). Lo que NUNCA se delega, en ningún nivel:
 * bloquear y borrar cuentas, cambiar roles de administrador, ver datos de evasión (IP y huellas) y tocar a otros
 * administradores o al titular. Eso es solo del titular.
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

/** Cada nivel alto implica el bajo de su área. */
const IMPLICA: Partial<Record<PermisoAdmin, PermisoAdmin>> = {
  users_manage: "users_view",
  moderation_manage: "moderation_view",
  invitations_manage: "invitations_send",
};

/** Añade lo implícito («gestionar» ⇒ el nivel bajo), sin repetidos y en el orden canónico. */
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
  for (const f of filas) for (const p of expandirPermisos(f.permisos)) unidos.add(p);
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
  /** La caducidad más lejana entre las concesiones vigentes (nula si alguna no caduca). */
  caducaEn: Date | null;
}

/** Permisos vigentes de varias personas de una vez (listados): `id → resumen`; quien no es delegada no aparece. */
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
