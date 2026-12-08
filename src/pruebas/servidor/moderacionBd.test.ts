// @vitest-environment node
// BE-16 b1 (migración 0015): estado de cuenta, historial de medidas de SOLO AÑADIR y huellas de correos bloqueados.
// Lo importante se prueba contra PostgreSQL de verdad (PGlite): las reglas las impone la BASE DE DATOS, no solo el código.
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { account, correosBloqueados, medidasCuenta, user } from "@/servidor/bd/esquema";
import { CARPETA_MIGRACIONES } from "@/servidor/bd/migrar";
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

const nuevaCuenta = (extra: Partial<typeof user.$inferInsert> = {}) =>
  bd
    .insert(user)
    .values({ id: "u1", name: "Ana", email: "ana@ejemplo.com", rol: "user", ...extra })
    .returning();

const medida = (extra: Partial<typeof medidasCuenta.$inferInsert> = {}) =>
  bd
    .insert(medidasCuenta)
    .values({
      cuenta: "u1",
      huellaCorreo: "h1",
      tipo: "suspend",
      categoria: "security",
      explicacion: "Texto que vio la persona",
      notaInterna: "Solo para mí",
      estadoAnterior: "active",
      estadoNuevo: "suspended",
      actor: "titular",
      ...extra,
    })
    .returning();

describe("estado de la cuenta (tabla user)", () => {
  it("una cuenta nueva está activa, sin avisos y sin fecha de suspensión", async () => {
    const [u] = await nuevaCuenta();
    expect(u).toMatchObject({
      estado: "active",
      avisosN: 0,
      ultimoAvisoEn: null,
      suspendidoEn: null,
    });
  });

  it("estado y fecha de suspensión van SIEMPRE a la par (restricción de la base de datos)", async () => {
    // «suspendida» sin fecha: el gateway (que mira la fecha) no la frenaría → se rechaza.
    expect(await motivoDelRechazo(nuevaCuenta({ estado: "suspended" }))).toMatch(
      /user_estado_coherente/,
    );
    // «activa» con fecha: el gateway la frenaría aunque la moderación la vea activa → se rechaza.
    expect(await motivoDelRechazo(nuevaCuenta({ suspendidoEn: new Date() }))).toMatch(
      /user_estado_coherente/,
    );
    // Las dos formas coherentes sí valen, también el bloqueo (que conserva la fecha).
    await nuevaCuenta({
      id: "u2",
      email: "b@e.com",
      estado: "suspended",
      suspendidoEn: new Date(),
    });
    await nuevaCuenta({ id: "u3", email: "c@e.com", estado: "blocked", suspendidoEn: new Date() });
  });

  it("rechaza un estado inventado y avisos fuera de 0–3", async () => {
    expect(
      await motivoDelRechazo(nuevaCuenta({ estado: "baneada", suspendidoEn: new Date() })),
    ).toMatch(/user_estado_valido/);
    expect(await motivoDelRechazo(nuevaCuenta({ avisosN: 4 }))).toMatch(/user_avisos_rango/);
    expect(await motivoDelRechazo(nuevaCuenta({ avisosN: -1 }))).toMatch(/user_avisos_rango/);
  });
});

describe("una cuenta suspendida o bloqueada es intocable para su dueño (migración 0018)", () => {
  const suspendida = (estado: "suspended" | "blocked" = "suspended") =>
    nuevaCuenta({ estado, suspendidoEn: new Date() });
  const credencial = () =>
    bd.insert(account).values({
      id: "a1",
      accountId: "u1",
      providerId: "credential",
      userId: "u1",
      password: "hash-viejo",
      updatedAt: new Date(),
    });

  it("NO se puede borrar (suspendida ni bloqueada) y sigue habiendo una sola fila", async () => {
    for (const estado of ["suspended", "blocked"] as const) {
      await suspendida(estado);
      expect(await motivoDelRechazo(bd.delete(user).where(eq(user.id, "u1")))).toMatch(
        /no se puede borrar/,
      );
      expect(await bd.select().from(user)).toHaveLength(1);
      await bd.transaction(async (tx) => {
        await tx.execute(sql`select set_config('jah.moderacion', 'on', true)`);
        await tx.delete(user);
      });
    }
  });

  it("quien tuvo ALGUNA penalización (aunque ya esté activa) no puede borrarse: solo el titular", async () => {
    // Historial de una suspensión ya levantada: la cuenta está activa, pero NO se puede borrar por sí misma.
    await nuevaCuenta();
    await medida({ tipo: "suspend" });
    expect(await motivoDelRechazo(bd.delete(user).where(eq(user.id, "u1")))).toMatch(
      /solo el titular puede borrarla/,
    );
    // Un aviso (penalización leve) vigente cuenta igual.
    await bd.insert(user).values({ id: "u2", name: "Bea", email: "b@e.com", avisosN: 1 });
    expect(await motivoDelRechazo(bd.delete(user).where(eq(user.id, "u2")))).toMatch(
      /solo el titular puede borrarla/,
    );
    // El titular (con la marca de moderación) sí puede, bajo su responsabilidad.
    await bd.transaction(async (tx) => {
      await tx.execute(sql`select set_config('jah.moderacion', 'on', true)`);
      await tx.delete(user).where(eq(user.id, "u2"));
    });
    expect((await bd.select().from(user)).map((u) => u.id)).toEqual(["u1"]);
  });

  it("al purgarse el historial (12 meses), la cuenta vuelve a poder borrarse con normalidad", async () => {
    await nuevaCuenta();
    await medida({ tipo: "suspend" });
    await bd.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL jah.retencion = 'on'`);
      await tx.delete(medidasCuenta);
    });
    await bd.delete(user).where(eq(user.id, "u1"));
    expect(await bd.select().from(user)).toHaveLength(0);
  });

  it("una cuenta SIN historial de penalización se borra con normalidad", async () => {
    await nuevaCuenta();
    await bd.delete(user).where(eq(user.id, "u1"));
    expect(await bd.select().from(user)).toHaveLength(0);
  });

  it("NO se pueden cambiar nombre, correo, imagen ni rol", async () => {
    await suspendida();
    for (const cambio of [
      { name: "Otro nombre" },
      { email: "nuevo@ejemplo.com" },
      { image: "http://x/y.png" },
      { emailVerified: true },
      { rol: "admin" },
    ]) {
      expect(await motivoDelRechazo(bd.update(user).set(cambio))).toMatch(/no se pueden modificar/);
    }
    expect(await bd.select().from(user)).toMatchObject([{ name: "Ana", email: "ana@ejemplo.com" }]);
  });

  it("NO se puede cambiar ni borrar su contraseña", async () => {
    await nuevaCuenta();
    await credencial();
    await bd.update(user).set({ estado: "suspended", suspendidoEn: new Date() });
    expect(await motivoDelRechazo(bd.update(account).set({ password: "hash-nuevo" }))).toMatch(
      /no se pueden modificar/,
    );
    expect(await motivoDelRechazo(bd.delete(account))).toMatch(/no se puede borrar/);
    expect((await bd.select().from(account))[0].password).toBe("hash-viejo");
  });

  it("una cuenta ACTIVA sí puede cambiar sus datos (nada cambia para el resto)", async () => {
    await nuevaCuenta();
    await credencial();
    await bd.update(user).set({ name: "Ana María" });
    await bd.update(account).set({ password: "hash-nuevo" });
    expect((await bd.select().from(user))[0].name).toBe("Ana María");
  });

  it("las medidas del titular (con la marca de moderación) sí pueden cambiar el estado y borrar", async () => {
    await nuevaCuenta();
    await credencial();
    await bd.transaction(async (tx) => {
      await tx.execute(sql`select set_config('jah.moderacion', 'on', true)`);
      await tx.update(user).set({ estado: "suspended", suspendidoEn: new Date() });
    });
    expect((await bd.select().from(user))[0].estado).toBe("suspended");
    await bd.transaction(async (tx) => {
      await tx.execute(sql`select set_config('jah.moderacion', 'on', true)`);
      await tx.delete(user); // en cascada borra también su credencial
    });
    expect(await bd.select().from(user)).toHaveLength(0);
    expect(await bd.select().from(account)).toHaveLength(0);
  });

  it("la marca vale solo dentro de su transacción (no se queda puesta en la conexión)", async () => {
    await suspendida();
    await bd.transaction(async (tx) => {
      await tx.execute(sql`select set_config('jah.moderacion', 'on', true)`);
    });
    expect(await motivoDelRechazo(bd.delete(user))).toMatch(/no se puede borrar/);
  });
});

describe("historial de medidas (medidas_cuenta): solo añadir", () => {
  it("se puede añadir y leer, con fecha automática", async () => {
    const [m] = await medida();
    expect(m.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(m.creadaEn).toBeInstanceOf(Date);
    expect(m).toMatchObject({ avisosN: 0, notaInterna: "Solo para mí" });
  });

  it("NO se puede modificar, borrar ni vaciar", async () => {
    await medida();
    expect(
      await motivoDelRechazo(bd.update(medidasCuenta).set({ explicacion: "otra cosa" })),
    ).toMatch(/solo añadir/);
    expect(await motivoDelRechazo(bd.delete(medidasCuenta))).toMatch(/solo añadir/);
    expect(await motivoDelRechazo(bd.execute(sql`TRUNCATE medidas_cuenta`))).toMatch(/solo añadir/);
    expect(await bd.select().from(medidasCuenta)).toHaveLength(1);
  });

  it("la tarea de retención (12 meses) SÍ puede borrar, y solo ella", async () => {
    await medida();
    await bd.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL jah.retencion = 'on'`);
      await tx.delete(medidasCuenta);
    });
    expect(await bd.select().from(medidasCuenta)).toHaveLength(0);
  });

  it("rechaza un tipo o un estado inventados", async () => {
    expect(await motivoDelRechazo(medida({ tipo: "ejecutar" }))).toMatch(/medidas_tipo_valido/);
    expect(await motivoDelRechazo(medida({ estadoAnterior: "borrada" }))).toMatch(
      /medidas_estado_valido/,
    );
  });

  it("sobrevive al BORRADO de la cuenta (no hay clave foránea: es la prueba de la diligencia)", async () => {
    await nuevaCuenta();
    await medida();
    await bd.transaction(async (tx) => {
      await tx.execute(sql`select set_config('jah.moderacion', 'on', true)`);
      await tx.delete(user).where(eq(user.id, "u1"));
    });
    const filas = await bd.select().from(medidasCuenta);
    expect(filas).toHaveLength(1);
    // Solo queda la huella del correo, nunca el correo.
    expect(filas[0].huellaCorreo).toBe("h1");
  });
});

describe("huellas de correos bloqueados", () => {
  it("una sola fila por huella", async () => {
    await bd.insert(correosBloqueados).values({ huella: "abc", categoria: "fraud" });
    expect(
      await motivoDelRechazo(
        bd.insert(correosBloqueados).values({ huella: "abc", categoria: "spam" }),
      ),
    ).toMatch(/correos_bloqueados/);
  });
});

describe("migración 0015 sobre datos que ya existían", () => {
  it("una cuenta que ya tenía fecha de suspensión (0011) pasa a «suspended» sin romper la restricción", async () => {
    // Base «antigua»: solo las migraciones hasta la 0014 (copia de la carpeta con el diario recortado).
    const tmp = mkdtempSync(join(tmpdir(), "mig-"));
    const cliente = new PGlite();
    try {
      cpSync(CARPETA_MIGRACIONES, tmp, { recursive: true });
      const diarioRuta = join(tmp, "meta", "_journal.json");
      const diario = JSON.parse(readFileSync(diarioRuta, "utf8")) as {
        entries: { tag: string }[];
      };
      const completo = diario.entries;
      writeFileSync(
        diarioRuta,
        JSON.stringify({
          ...diario,
          entries: completo.filter((e) => e.tag < "0015"),
        }),
      );
      const antigua = drizzle(cliente);
      await migrate(antigua, { migrationsFolder: tmp });
      await antigua.execute(sql`
        insert into "user" (id, name, email, rol, suspendido_en)
        values ('vieja', 'Vieja', 'vieja@e.com', 'user', now()), ('sana', 'Sana', 'sana@e.com', 'user', null)`);
      // Ahora, la carpeta COMPLETA (con la 0015) sobre esa misma base.
      await migrate(antigua, { migrationsFolder: CARPETA_MIGRACIONES });
      const filas = await antigua.execute(sql`select id, estado from "user" order by id`);
      expect(filas.rows).toEqual([
        { id: "sana", estado: "active" },
        { id: "vieja", estado: "suspended" },
      ]);
    } finally {
      await cliente.close();
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
