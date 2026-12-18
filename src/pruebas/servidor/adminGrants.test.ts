// @vitest-environment node
// BE-13 paso 1 (migración 0028): permisos de administrador delegado. Las reglas las impone la BASE DE DATOS.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  concederPermisos,
  concesionesVigentes,
  permisosVigentes,
  revocarPermisos,
} from "@/servidor/admin/permisos";
import { adminGrants } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { crearBdPrueba } from "./bdPrueba";

let bd: Bd;
let cerrar: () => Promise<void>;
beforeEach(async () => ({ bd, cerrar } = await crearBdPrueba()));
afterEach(() => cerrar());

const T0 = new Date("2026-12-10T10:00:00Z");
const MAS = (dias: number) => new Date(T0.getTime() + dias * 86_400_000);

async function motivo(op: PromiseLike<unknown>): Promise<string> {
  try {
    await op;
  } catch (e) {
    const err = e as Error & { cause?: Error };
    return `${err.message} ${err.cause?.message ?? ""}`;
  }
  throw new Error("Se esperaba que la base de datos rechazara la operación");
}

describe("permisosVigentes", () => {
  it("sin concesión no hay permisos", async () => {
    expect(await permisosVigentes(bd, "u1", T0)).toEqual([]);
  });

  it("devuelve los permisos concedidos, por separado (mínimo privilegio)", async () => {
    await concederPermisos(bd, {
      userId: "u1",
      permisos: ["invitations_manage"],
      por: "t",
      caducaEn: null,
      ahora: T0,
    });
    expect(await permisosVigentes(bd, "u1", T0)).toEqual([
      "invitations_send",
      "invitations_manage",
    ]);
    expect(await permisosVigentes(bd, "u2", T0)).toEqual([]);
  });

  it("caduca solo: antes de la fecha vale, desde la fecha no", async () => {
    await concederPermisos(bd, {
      userId: "u1",
      permisos: ["moderation_manage"],
      por: "t",
      caducaEn: MAS(7),
      ahora: T0,
    });
    expect(await permisosVigentes(bd, "u1", MAS(6))).toEqual([
      "moderation_view",
      "moderation_manage",
    ]);
    expect(await permisosVigentes(bd, "u1", MAS(7))).toEqual([]);
    expect(await permisosVigentes(bd, "u1", MAS(30))).toEqual([]);
  });

  it("revocar quita todo al instante y deja el rastro", async () => {
    await concederPermisos(bd, {
      userId: "u1",
      permisos: ["moderation_manage", "invitations_manage"],
      por: "t",
      caducaEn: null,
      ahora: T0,
    });
    expect(await revocarPermisos(bd, "u1", "t", MAS(1))).toBe(1);
    expect(await permisosVigentes(bd, "u1", MAS(1))).toEqual([]);
    const [fila] = await bd.select().from(adminGrants);
    expect(fila.revocadaPor).toBe("t");
    // Revocar a quien no tiene nada no falla.
    expect(await revocarPermisos(bd, "u1", "t", MAS(2))).toBe(0);
  });

  it("cambiar permisos o caducidad revoca la anterior y crea otra (historial completo)", async () => {
    await concederPermisos(bd, {
      userId: "u1",
      permisos: ["moderation_manage"],
      por: "t",
      caducaEn: null,
      ahora: T0,
    });
    await concederPermisos(bd, {
      userId: "u1",
      permisos: ["invitations_manage"],
      por: "t",
      caducaEn: MAS(30),
      ahora: MAS(1),
    });
    expect(await permisosVigentes(bd, "u1", MAS(2))).toEqual([
      "invitations_send",
      "invitations_manage",
    ]);
    expect(await concesionesVigentes(bd, "u1", MAS(2))).toHaveLength(1);
    expect(await bd.select().from(adminGrants)).toHaveLength(2);
  });
});

describe("la base de datos protege el historial", () => {
  const insertar = (extra: Partial<typeof adminGrants.$inferInsert> = {}) =>
    bd
      .insert(adminGrants)
      .values({ userId: "u1", permisos: ["moderation_manage"], concedidaPor: "t", ...extra })
      .returning();

  it("rechaza permisos vacíos, desconocidos o repetidos de más", async () => {
    expect(await motivo(insertar({ permisos: [] }))).toContain("admin_grants_permisos_validos");
    expect(await motivo(insertar({ permisos: ["owner"] }))).toContain(
      "admin_grants_permisos_validos",
    );
    expect(
      await motivo(
        insertar({
          permisos: [
            "users_view",
            "users_manage",
            "moderation_view",
            "moderation_manage",
            "invitations_send",
            "invitations_manage",
            "users_view",
          ],
        }),
      ),
    ).toContain("admin_grants_permisos_validos");
  });

  it("no se puede borrar ni vaciar la tabla", async () => {
    const [f] = await insertar();
    expect(await motivo(bd.delete(adminGrants).where(eq(adminGrants.id, f.id)))).toContain(
      "solo añadir",
    );
  });

  it("no se pueden ampliar permisos ni la caducidad de una fila existente", async () => {
    const [f] = await insertar();
    expect(
      await motivo(
        bd
          .update(adminGrants)
          .set({ permisos: ["moderation_manage", "invitations_manage"] })
          .where(eq(adminGrants.id, f.id)),
      ),
    ).toContain("solo añadir");
    expect(
      await motivo(
        bd
          .update(adminGrants)
          .set({ caducaEn: MAS(999) })
          .where(eq(adminGrants.id, f.id)),
      ),
    ).toContain("solo añadir");
  });

  it("una concesión revocada no se puede «resucitar» ni revocar dos veces", async () => {
    const [f] = await insertar();
    await bd
      .update(adminGrants)
      .set({ revocadaEn: T0, revocadaPor: "t" })
      .where(eq(adminGrants.id, f.id));
    expect(
      await motivo(
        bd
          .update(adminGrants)
          .set({ revocadaEn: null, revocadaPor: null })
          .where(eq(adminGrants.id, f.id)),
      ),
    ).toContain("solo añadir");
    expect(
      await motivo(
        bd
          .update(adminGrants)
          .set({ revocadaEn: MAS(1) })
          .where(eq(adminGrants.id, f.id)),
      ),
    ).toContain("solo añadir");
  });

  it("exige quién revoca junto con cuándo", async () => {
    const [f] = await insertar();
    expect(
      await motivo(bd.update(adminGrants).set({ revocadaEn: T0 }).where(eq(adminGrants.id, f.id))),
    ).toContain("admin_grants_revocacion_coherente");
  });
});
