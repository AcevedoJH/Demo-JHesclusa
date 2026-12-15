/**
 * Acceso con proveedores: reglas sobre las CUENTAS (doc 20 §3.2 bis). Aquí se decide a quién se deja entrar y qué se
 * vincula; el proveedor solo aporta una identidad (ver `tipos.ts`). Todo son funciones sobre la base de datos, sin
 * HTTP, para probarlas a fondo.
 *
 * Reglas que se cumplen:
 *  - NUNCA se vincula solo por tener el mismo correo (riesgo de secuestro, T16): entrar con un proveedor solo funciona
 *    si esa cuenta del proveedor YA está vinculada; vincular es una acción de la persona, con sesión y reautenticación.
 *  - Una cuenta del proveedor está en UNA sola cuenta de JHesclusa, y una cuenta vincula cada proveedor una vez.
 *  - Quien necesita un segundo factor propio (administración, o 2FA activado) NO entra con un proveedor: usa contraseña
 *    y su segundo factor. Es más estricto que «delegar en el 2FA del proveedor» y cierra el hueco de los administradores.
 *  - No se puede desvincular la última vía de entrada.
 */
import { and, count, eq, isNotNull, ne } from "drizzle-orm";
import { permisosVigentes } from "../../admin/permisos";
import { account, cuentasVinculadas, user } from "../../bd/esquema";
import type { Bd } from "../../bd/tipos";
import type { IdentidadExterna, ProveedorAcceso } from "./tipos";

export type Vinculo = typeof cuentasVinculadas.$inferSelect;

/** La cuenta de JHesclusa a la que está vinculada esta identidad, si alguna. */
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

/** ¿Tiene contraseña propia (cuenta de acceso con correo)? */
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
 * ¿Esta cuenta debe pasar por su PROPIO segundo factor al entrar? Sí si es el titular o delegada con permisos de
 * administración, o si ella misma activó el 2FA. Esas cuentas no abren sesión con un proveedor: usan contraseña + 2FA.
 */
export async function exigeSegundoFactorPropio(bd: Bd, userId: string): Promise<boolean> {
  const [u] = await bd
    .select({ rol: user.rol, dosFactores: user.twoFactorEnabled })
    .from(user)
    .where(eq(user.id, userId));
  if (!u) return true; // ante la duda, el lado seguro
  if (u.dosFactores === true || u.rol !== "user") return true;
  return (await permisosVigentes(bd, userId)).length > 0;
}

export type ResultadoVincular = "ok" | "otra_cuenta" | "ya_tiene_proveedor";

/**
 * Vincula una identidad a una cuenta. NO decide si la persona puede hacerlo (eso es de la ruta: sesión + reautenticación).
 * Es idempotente: vincular lo que ya está vinculado a ESTA cuenta cuenta como `ok`.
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
  return "ya_tiene_proveedor"; // esta cuenta ya tiene OTRA cuenta de ese proveedor
}

/** Anota el uso (para «último acceso con Google» en Mi cuenta) y refresca el correo que dio el proveedor. */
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

/** Quita un proveedor. Si fuera la ÚLTIMA vía de entrada (sin contraseña y sin otro proveedor), no se hace. */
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
