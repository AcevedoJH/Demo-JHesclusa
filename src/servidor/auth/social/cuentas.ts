/**
 * Sign-in with providers: rules about ACCOUNTS. This is where it is decided who may sign in and what gets linked;
 * the provider only supplies an identity (see `tipos.ts`). Everything here is functions over the database, with no
 * HTTP, so they can be tested thoroughly.
 *
 * Rules enforced:
 *  - NEVER link merely because the email is the same (account-takeover risk): signing in with a provider only works
 *    if that provider account is ALREADY linked; linking is an action by the person, with a session and re-authentication.
 *  - A provider account belongs to ONE JHesclusa account only, and an account links each provider once.
 *  - Anyone who needs their own second factor (administration, or 2FA switched on) does NOT sign in with a provider: they use
 *    password and their second factor. This is stricter than "delegating to the provider's 2FA" and closes the admin loophole.
 *  - The last way of signing in cannot be unlinked.
 */
import { and, count, eq, isNotNull, ne } from "drizzle-orm";
import { permisosVigentes } from "../../admin/permisos";
import { account, cuentasVinculadas, user } from "../../bd/esquema";
import type { Bd } from "../../bd/tipos";
import type { IdentidadExterna, ProveedorAcceso } from "./tipos";

export type Vinculo = typeof cuentasVinculadas.$inferSelect;

/** The JHesclusa account this identity is linked to, if any. */
export async function buscarVinculo(
  bd: Bd,
  proveedor: ProveedorAcceso,
  idExterno: string,
): Promise<Vinculo | null> {
  const [f] = await bd
    .select()
    .from(cuentasVinculadas)
    .where(
      and(eq(cuentasVinculadas.proveedor, proveedor), eq(cuentasVinculadas.idExterno, idExterno)),
    );
  return f ?? null;
}

export async function listarVinculos(bd: Bd, userId: string): Promise<Vinculo[]> {
  return bd.select().from(cuentasVinculadas).where(eq(cuentasVinculadas.userId, userId));
}

/** Does it have its own password (an email sign-in account)? */
export async function tieneContrasena(bd: Bd, userId: string): Promise<boolean> {
  const [f] = await bd
    .select({ id: account.id })
    .from(account)
    .where(
      and(
        eq(account.userId, userId),
        eq(account.providerId, "credential"),
        isNotNull(account.password),
      ),
    );
  return f !== undefined;
}

/**
 * Must this account go through its OWN second factor when signing in? Yes if it is the owner or a delegate with
 * administration permissions, or if it switched on 2FA itself. Those accounts do not open a session with a provider:
 * they use password + 2FA.
 */
export async function exigeSegundoFactorPropio(bd: Bd, userId: string): Promise<boolean> {
  const [u] = await bd
    .select({ rol: user.rol, dosFactores: user.twoFactorEnabled })
    .from(user)
    .where(eq(user.id, userId));
  if (!u) return true; // when in doubt, the safe side
  if (u.dosFactores === true || u.rol !== "user") return true;
  return (await permisosVigentes(bd, userId)).length > 0;
}

export type ResultadoVincular = "ok" | "otra_cuenta" | "ya_tiene_proveedor";

/**
 * Links an identity to an account. It does NOT decide whether the person may do it (that is the route's job: session + re-authentication).
 * It is idempotent: linking what is already linked to THIS account counts as `ok`.
 */
export async function vincular(
  bd: Bd,
  userId: string,
  i: IdentidadExterna,
): Promise<ResultadoVincular> {
  const insertadas = await bd
    .insert(cuentasVinculadas)
    .values({
      userId,
      proveedor: i.proveedor,
      idExterno: i.idExterno,
      correoProveedor: i.correo,
      correoVerificado: i.correoVerificado,
    })
    .onConflictDoNothing()
    .returning({ id: cuentasVinculadas.id });
  if (insertadas.length > 0) return "ok";
  const existente = await buscarVinculo(bd, i.proveedor, i.idExterno);
  if (existente) return existente.userId === userId ? "ok" : "otra_cuenta";
  return "ya_tiene_proveedor"; // this account already has ANOTHER account from that provider
}

/** Records the use (for "last sign-in with Google" in My account) and refreshes the email the provider gave. */
export async function anotarUso(bd: Bd, v: Vinculo, i: IdentidadExterna): Promise<void> {
  await bd
    .update(cuentasVinculadas)
    .set({
      ultimoUsoEn: new Date(),
      correoProveedor: i.correo,
      correoVerificado: i.correoVerificado,
    })
    .where(eq(cuentasVinculadas.id, v.id));
}

export type ResultadoDesvincular = "ok" | "no_vinculada" | "unica_via";

/** Removes a provider. If it were the LAST way of signing in (no password and no other provider), it is not done. */
export async function desvincular(
  bd: Bd,
  userId: string,
  proveedor: ProveedorAcceso,
): Promise<ResultadoDesvincular> {
  return bd.transaction(async (tx) => {
    const [actual] = await tx
      .select({ id: cuentasVinculadas.id })
      .from(cuentasVinculadas)
      .where(and(eq(cuentasVinculadas.userId, userId), eq(cuentasVinculadas.proveedor, proveedor)))
      .for("update");
    if (!actual) return "no_vinculada";
    const [otros] = await tx
      .select({ n: count() })
      .from(cuentasVinculadas)
      .where(and(eq(cuentasVinculadas.userId, userId), ne(cuentasVinculadas.proveedor, proveedor)));
    const conClave = await tieneContrasena(tx as unknown as Bd, userId);
    if (!conClave && (otros?.n ?? 0) === 0) return "unica_via";
    await tx.delete(cuentasVinculadas).where(eq(cuentasVinculadas.id, actual.id));
    return "ok";
  });
}
