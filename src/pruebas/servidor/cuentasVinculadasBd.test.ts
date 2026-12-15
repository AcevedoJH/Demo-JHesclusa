// @vitest-environment node
// BE-15 paso 2 (migración 0038): cuentas de proveedores (Google, Microsoft, GitHub) vinculadas a una cuenta.
// Se prueba contra PostgreSQL de verdad (PGlite): las reglas las impone la BASE DE DATOS, no solo el código.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cuentasVinculadas, PROVEEDORES_ACCESO, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { crearBdPrueba } from "./bdPrueba";

let bd: Bd;
let cerrar: () => Promise<void>;
beforeEach(async () => ({ bd, cerrar } = await crearBdPrueba()));
afterEach(() => cerrar());

/** Drizzle envuelve el error de la base de datos («Failed query»): el motivo real está en `cause`. */
async function motivoDelRechazo(operacion: PromiseLike<unknown>): Promise<string> {
  try {
    await operacion;
  } catch (e) {
    const err = e as Error & { cause?: Error };
    return `${err.message} ${err.cause?.message ?? ""}`;
  }
  throw new Error("Se esperaba que la base de datos rechazara la operación");
}

const cuenta = (id: string, email: string) =>
  bd.insert(user).values({ id, name: id, email, rol: "user" });

const vincular = (extra: Partial<typeof cuentasVinculadas.$inferInsert> = {}) =>
  bd
    .insert(cuentasVinculadas)
    .values({ userId: "u1", proveedor: "google", idExterno: "1234567890", ...extra })
    .returning();

describe("cuentas vinculadas (tabla cuentas_vinculadas)", () => {
  it("guarda solo lo mínimo: proveedor, identificador, correo y si venía verificado", async () => {
    await cuenta("u1", "ana@ejemplo.com");
    const [fila] = await vincular({ correoProveedor: "ana@gmail.com", correoVerificado: true });
    expect(Object.keys(fila).sort()).toEqual(
      [
        "correoProveedor",
        "correoVerificado",
        "id",
        "idExterno",
        "proveedor",
        "ultimoUsoEn",
        "userId",
        "vinculadaEn",
      ].sort(),
    ); // ni tokens ni imagen de perfil: no hay dónde guardarlos
    expect(fila).toMatchObject({ correoVerificado: true, ultimoUsoEn: null });
  });

  it("por defecto el correo del proveedor NO se da por verificado", async () => {
    await cuenta("u1", "ana@ejemplo.com");
    const [fila] = await vincular({ proveedor: "microsoft" });
    expect(fila.correoVerificado).toBe(false);
  });

  it("admite exactamente los tres proveedores de los botones del login", async () => {
    expect(PROVEEDORES_ACCESO).toEqual(["google", "microsoft", "github"]);
    await cuenta("u1", "ana@ejemplo.com");
    for (const p of PROVEEDORES_ACCESO) await vincular({ proveedor: p, idExterno: `id-${p}` });
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(3);
    expect(await motivoDelRechazo(vincular({ proveedor: "apple", idExterno: "x" }))).toMatch(
      /cuentas_vinculadas_proveedor_valido/,
    );
  });

  it("la misma cuenta de un proveedor no puede estar en dos cuentas de JHesclusa", async () => {
    await cuenta("u1", "ana@ejemplo.com");
    await cuenta("u2", "luis@ejemplo.com");
    await vincular();
    expect(await motivoDelRechazo(vincular({ userId: "u2" }))).toMatch(
      /cuentas_vinculadas_proveedor_id/,
    );
    // el mismo identificador en OTRO proveedor es otra persona distinta: sí se permite
    await vincular({ userId: "u2", proveedor: "github" });
  });

  it("una cuenta no vincula dos veces el mismo proveedor", async () => {
    await cuenta("u1", "ana@ejemplo.com");
    await vincular();
    expect(await motivoDelRechazo(vincular({ idExterno: "otro" }))).toMatch(
      /cuentas_vinculadas_usuario_proveedor/,
    );
  });

  it("rechaza identificadores vacíos o demasiado largos y correos desmesurados", async () => {
    await cuenta("u1", "ana@ejemplo.com");
    expect(await motivoDelRechazo(vincular({ idExterno: "" }))).toMatch(
      /cuentas_vinculadas_id_largo/,
    );
    expect(await motivoDelRechazo(vincular({ idExterno: "x".repeat(256) }))).toMatch(
      /cuentas_vinculadas_id_largo/,
    );
    expect(
      await motivoDelRechazo(vincular({ correoProveedor: `${"a".repeat(320)}@x.es` })),
    ).toMatch(/cuentas_vinculadas_correo_largo/);
  });

  it("no puede apuntar a una cuenta que no existe", async () => {
    expect(await motivoDelRechazo(vincular({ userId: "fantasma" }))).toMatch(
      /foreign key|user_id/i,
    );
  });

  it("al borrar la cuenta (baja o purga) se borran también sus vinculaciones", async () => {
    await cuenta("u1", "ana@ejemplo.com");
    await vincular();
    await bd.delete(user).where(eq(user.id, "u1"));
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(0);
  });
});
