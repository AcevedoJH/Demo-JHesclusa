// @vitest-environment node
// BE-14: el historial de medidas se purga a los 12 meses del LEVANTAMIENTO de la sanción (doc 11 §12.4).
// Un bloqueo no se levanta nunca → no se purga; una medida marcada como evidencia frena la purga de toda la cuenta.
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import {
  auditoria,
  declaracionesCuenta,
  huellasPenalizacion,
  medidasCuenta,
  senalesEvasion,
  session,
  user,
} from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { purgarHistorialAntiguo } from "@/servidor/moderacion/retencion";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let titular: ClientePrueba;
let ana: string;

const hace = (meses: number, dias = 0) => {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - meses);
  d.setUTCDate(d.getUTCDate() - dias);
  return d;
};

/** Inserta una medida con la fecha indicada (el historial es de solo añadir: aquí se simula el paso del tiempo). */
async function medida(tipo: string, creadaEn: Date, cuenta = ana) {
  const [m] = await bd
    .insert(medidasCuenta)
    .values({
      cuenta,
      huellaCorreo: "h".repeat(64),
      tipo,
      categoria: tipo === "reactivate" ? null : "spam",
      estadoAnterior: tipo === "reactivate" ? "suspended" : "active",
      estadoNuevo: tipo === "reactivate" ? "active" : tipo === "block" ? "blocked" : "suspended",
      actor: "titular",
      creadaEn,
    })
    .returning();
  return m!;
}
const cuantas = async (cuenta = ana) =>
  (await bd.select().from(medidasCuenta).where(eq(medidasCuenta.cuenta, cuenta))).length;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  titular = new ClientePrueba(srv);
  await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  const alta = await abierta.api.signUpEmail({
    body: { email: "ana@ejemplo.com", password: CLAVE_PRUEBA, name: "Ana" },
  });
  ana = alta.user.id;
  await bd.delete(session).where(eq(session.userId, ana));
});
afterEach(() => cerrarBd());

describe("purga del historial a los 12 meses del levantamiento", () => {
  it("suspensión levantada hace más de 12 meses: se borra todo (medidas, huellas, señales, declaraciones)", async () => {
    const s = await medida("suspend", hace(20));
    await medida("reactivate", hace(13));
    await bd.insert(huellasPenalizacion).values({ medida: s.id, huellaIp: "a", huellaRed: "b" });
    await bd
      .insert(senalesEvasion)
      .values({ cuenta: ana, medida: s.id, nivel: "exact", motivo: "login" });
    await bd
      .insert(declaracionesCuenta)
      .values({ cuenta: ana, medida: s.id, texto: "Esto es una declaración de prueba larga." });
    const r = await purgarHistorialAntiguo(srv);
    expect(r).toEqual({ cuentas: 1, medidas: 2 });
    expect(await cuantas()).toBe(0);
    expect(await bd.select().from(huellasPenalizacion)).toHaveLength(0);
    expect(await bd.select().from(senalesEvasion)).toHaveLength(0);
    expect(await bd.select().from(declaracionesCuenta)).toHaveLength(0);
    const a = (await bd.select().from(auditoria)).find(
      (x) => x.accion === "moderacion.purgar_historial",
    );
    expect(a?.detalles).toEqual({ cuentas: 1, medidas: 2 });
  });

  it("cuenta desde el LEVANTAMIENTO, no desde la sanción: impuesta hace 3 años pero levantada hace 2 meses → se queda", async () => {
    await medida("suspend", hace(36));
    await medida("reactivate", hace(2));
    expect(await purgarHistorialAntiguo(srv)).toEqual({ cuentas: 0, medidas: 0 });
    expect(await cuantas()).toBe(2);
  });

  it("un bloqueo no se levanta nunca: no se purga por antiguo que sea", async () => {
    await medida("suspend", hace(40));
    await medida("block", hace(30));
    expect((await purgarHistorialAntiguo(srv)).cuentas).toBe(0);
    expect(await cuantas()).toBe(2);
  });

  it("si la penalizaron otra vez después, el plazo se reinicia (la última medida no es una reactivación)", async () => {
    await medida("suspend", hace(30));
    await medida("reactivate", hace(24));
    await medida("suspend", hace(1));
    expect((await purgarHistorialAntiguo(srv)).cuentas).toBe(0);
    expect(await cuantas()).toBe(3);
  });

  it("con avisos todavía vigentes no se purga", async () => {
    await medida("suspend", hace(20));
    await medida("reactivate", hace(13));
    await bd
      .update(user)
      .set({ avisosN: 1, ultimoAvisoEn: hace(3) })
      .where(eq(user.id, ana));
    expect((await purgarHistorialAntiguo(srv)).cuentas).toBe(0);
    // Cuando el aviso caduca (12 meses del último), ya se puede.
    await bd
      .update(user)
      .set({ ultimoAvisoEn: hace(13) })
      .where(eq(user.id, ana));
    expect((await purgarHistorialAntiguo(srv)).cuentas).toBe(1);
  });

  it("una cuenta que sigue suspendida no se toca", async () => {
    await medida("suspend", hace(20));
    await medida("reactivate", hace(13));
    await bd
      .update(user)
      .set({ estado: "suspended", suspendidoEn: new Date() })
      .where(eq(user.id, ana));
    expect((await purgarHistorialAntiguo(srv)).cuentas).toBe(0);
  });

  it("si la cuenta ya no existe (se dio de baja tras levantarse), también se purga su historial", async () => {
    const fantasma = "persona-que-ya-no-existe";
    await medida("suspend", hace(20), fantasma);
    await medida("reactivate", hace(13), fantasma);
    expect((await purgarHistorialAntiguo(srv)).cuentas).toBe(1);
    expect(await cuantas(fantasma)).toBe(0);
  });

  it("solo toca a la cuenta que cumple: la de otra persona queda intacta", async () => {
    await medida("suspend", hace(20));
    await medida("reactivate", hace(13));
    await medida("suspend", hace(1), "otra-persona");
    await purgarHistorialAntiguo(srv);
    expect(await cuantas("otra-persona")).toBe(1);
  });
});

describe("conservar como evidencia", () => {
  async function conPurgable() {
    const s = await medida("suspend", hace(20));
    await medida("reactivate", hace(13));
    return s;
  }
  const marcar = (id: string, cuerpo: unknown) =>
    titular.pedir("PUT /admin/measures/:id/retention", cuerpo, { params: { id } });

  it("una medida marcada frena la purga de TODO el historial de la cuenta", async () => {
    const s = await conPurgable();
    expect((await marcar(s.id, { reason: "possible_crime" })).status).toBe(204);
    expect((await purgarHistorialAntiguo(srv)).cuentas).toBe(0);
    expect(await cuantas()).toBe(2);
  });

  it("soltarla devuelve el plazo normal y deja rastro", async () => {
    const s = await conPurgable();
    await marcar(s.id, { reason: "legal_request" });
    expect(
      (
        await titular.pedir("DELETE /admin/measures/:id/retention", undefined, {
          params: { id: s.id },
        })
      ).status,
    ).toBe(204);
    expect((await purgarHistorialAntiguo(srv)).cuentas).toBe(1);
    const acciones = (await bd.select().from(auditoria)).map((a) => a.accion);
    expect(acciones).toEqual(
      expect.arrayContaining(["moderacion.conservar_medida", "moderacion.soltar_medida"]),
    );
  });

  it("«otro» exige una nota; los motivos de la lista no; uno inventado se rechaza", async () => {
    const s = await conPurgable();
    expect((await marcar(s.id, { reason: "other" })).status).toBe(422);
    expect((await marcar(s.id, { reason: "other", note: "ok" })).status).toBe(422);
    expect((await marcar(s.id, { reason: "inventado" })).status).toBe(422);
    expect(
      (await marcar(s.id, { reason: "other", note: "Denuncia presentada en comisaría" })).status,
    ).toBe(204);
  });

  it("la ficha muestra la marca; una medida inexistente da 404; soltar una no marcada, 404", async () => {
    const s = await conPurgable();
    await marcar(s.id, { reason: "court_order" });
    const f = await titular.pedir("GET /admin/users/:id", undefined, { params: { id: ana } });
    const m = (f.cuerpo.measures as { id: string; retention: { reason: string } | null }[]).find(
      (x) => x.id === s.id,
    );
    expect(m?.retention?.reason).toBe("court_order");
    expect(
      (await marcar("00000000-0000-0000-0000-000000000000", { reason: "possible_crime" })).status,
    ).toBe(404);
    expect(
      (
        await titular.pedir("DELETE /admin/measures/:id/retention", undefined, {
          params: { id: "00000000-0000-0000-0000-000000000000" },
        })
      ).status,
    ).toBe(404);
  });

  it("solo el titular: sin sesión 401 y una persona normal 403", async () => {
    const s = await conPurgable();
    expect(
      (
        await new ClientePrueba(srv).pedir(
          "PUT /admin/measures/:id/retention",
          { reason: "possible_crime" },
          { params: { id: s.id } },
        )
      ).status,
    ).toBe(401);
    const c = new ClientePrueba(srv);
    await c.pedir("POST /auth/login", { email: "ana@ejemplo.com", password: CLAVE_PRUEBA });
    expect(
      (
        await c.pedir(
          "PUT /admin/measures/:id/retention",
          { reason: "possible_crime" },
          { params: { id: s.id } },
        )
      ).status,
    ).toBe(403);
  });
});

describe("el historial sigue siendo de solo añadir", () => {
  it("el interruptor de conservar solo deja tocar las columnas conservar_*", async () => {
    const m = await medida("suspend", hace(1));
    await expect(
      bd.update(medidasCuenta).set({ explicacion: "reescrita" }).where(eq(medidasCuenta.id, m.id)),
    ).rejects.toThrow();
    await expect(
      bd.transaction(async (tx) => {
        await tx.execute(sql`select set_config('jah.conservar', 'on', true)`);
        await tx
          .update(medidasCuenta)
          .set({ explicacion: "reescrita" })
          .where(eq(medidasCuenta.id, m.id));
      }),
    ).rejects.toThrow();
    const [f] = await bd.select().from(medidasCuenta).where(eq(medidasCuenta.id, m.id));
    expect(f?.explicacion).toBeNull();
  });

  it("sin el interruptor de retención no se puede borrar", async () => {
    const m = await medida("suspend", hace(1));
    await expect(bd.delete(medidasCuenta).where(eq(medidasCuenta.id, m.id))).rejects.toThrow();
  });
});
