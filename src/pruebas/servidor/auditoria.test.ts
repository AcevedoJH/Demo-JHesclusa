// @vitest-environment node
// La auditoría es de SOLO AÑADIR: lo protege la propia base de datos (disparador), no solo el código.
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria } from "@/servidor/bd/esquema";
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

const anotar = () =>
  bd
    .insert(auditoria)
    .values({
      actor: "u1",
      accion: "publicacion.aprobar",
      referencia: "j-1",
      detalles: { version: 3 },
    })
    .returning();

describe("auditoría de solo añadir", () => {
  it("se puede añadir y leer (con fecha automática)", async () => {
    const [fila] = await anotar();
    expect(fila.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(fila.cuando).toBeInstanceOf(Date);
    expect(fila.detalles).toEqual({ version: 3 });
  });

  it("NO se puede modificar, borrar ni vaciar", async () => {
    await anotar();
    expect(await motivoDelRechazo(bd.update(auditoria).set({ actor: "otro" }))).toMatch(
      /solo añadir/,
    );
    expect(await motivoDelRechazo(bd.delete(auditoria))).toMatch(/solo añadir/);
    expect(await motivoDelRechazo(bd.execute(sql`TRUNCATE auditoria`))).toMatch(/solo añadir/);
    expect(await bd.select().from(auditoria)).toHaveLength(1);
  });

  it("la tarea de retención SÍ puede borrar, pero solo si lo declara en su transacción", async () => {
    await anotar();
    await bd.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL jah.retencion = 'on'`);
      await tx.delete(auditoria);
    });
    expect(await bd.select().from(auditoria)).toHaveLength(0);
  });
});
