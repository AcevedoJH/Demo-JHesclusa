// @vitest-environment node
// BE-17: bandeja de denuncias del titular (DSA art. 16): listar, pasar a revisión, resolver o rechazar con decisión motivada.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import { auditoria, denuncias, session } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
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
const correos: MensajeCorreo[] = [];
const DECISION = "Hemos retirado el contenido tras revisarlo.";

async function crear(extra: Partial<typeof denuncias.$inferInsert> = {}) {
  const [d] = await bd
    .insert(denuncias)
    .values({
      referencia: `DEN-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      contenido: "c",
      ubicacion: "https://x.es/1",
      motivo: "m",
      nombre: "Marta",
      correo: "marta@ejemplo.com",
      buenaFe: true,
      ...extra,
    })
    .returning();
  return d!;
}
const decidir = (id: string, cuerpo: unknown) =>
  titular.pedir("PATCH /admin/abuse-reports/:id", cuerpo, { params: { id } });

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  correos.length = 0;
  srv.correo = {
    enviar: async (m) => {
      correos.push(m);
      return { entregado: true };
    },
  };
  titular = new ClientePrueba(srv);
  await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
});
afterEach(() => cerrarBd());

describe("listar", () => {
  it("abiertas primero, con abuso infantil arriba, y las cerradas al final; filtro por estado", async () => {
    const vieja = await crear({ recibidaEn: new Date(Date.now() - 5 * 86_400_000) });
    const infantil = await crear({ abusoInfantil: true, nombre: null, correo: null });
    const cerrada = await crear({ estado: "resolved", decision: DECISION, decididaEn: new Date() });
    const nueva = await crear();
    const r = await titular.pedir("GET /admin/abuse-reports");
    expect(r.status).toBe(200);
    const orden = (r.cuerpo.items as { id: string }[]).map((x) => x.id);
    expect(orden).toEqual([infantil.id, vieja.id, nueva.id, cerrada.id]);
    const f = await titular.pedir("GET /admin/abuse-reports", undefined, {
      consulta: { status: "resolved" },
    });
    expect((f.cuerpo.items as unknown[]).length).toBe(1);
    expect(
      (await titular.pedir("GET /admin/abuse-reports", undefined, { consulta: { status: "x" } }))
        .status,
    ).toBe(422);
  });
});

describe("decidir", () => {
  it("recibida → en revisión → resuelta, con aviso a quien denunció y rastro sin datos", async () => {
    const d = await crear();
    expect((await decidir(d.id, { status: "under_review" })).cuerpo.status).toBe("under_review");
    expect(correos).toHaveLength(0);
    const r = await decidir(d.id, { status: "resolved", decision: DECISION });
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ status: "resolved", decision: DECISION, notified: true });
    expect(correos[0]).toMatchObject({ para: "marta@ejemplo.com" });
    expect(correos[0]!.texto).toContain(DECISION);
    const a = (await bd.select().from(auditoria)).filter((x) => x.accion === "denuncia.decidir");
    expect(a).toHaveLength(2);
    expect(JSON.stringify(a)).not.toContain("marta@ejemplo.com");
  });

  it("rechazar directamente desde recibida vale; cerrar exige decisión motivada (≥ 10)", async () => {
    const d = await crear();
    expect((await decidir(d.id, { status: "rejected" })).status).toBe(422);
    expect((await decidir(d.id, { status: "rejected", decision: "corto" })).status).toBe(422);
    expect((await decidir(d.id, { status: "rejected", decision: DECISION })).status).toBe(200);
  });

  it("una cerrada no se reabre (409) y una inexistente da 404", async () => {
    const d = await crear();
    await decidir(d.id, { status: "resolved", decision: DECISION });
    const r = await decidir(d.id, { status: "under_review" });
    expect([r.status, r.cuerpo.code]).toEqual([409, "invalid_transition"]);
    expect((await decidir(d.id, { status: "rejected", decision: DECISION })).status).toBe(409);
    expect(
      (await decidir("00000000-0000-0000-0000-000000000000", { status: "under_review" })).status,
    ).toBe(404);
  });

  it("sin correo de quien avisó (abuso infantil) no se envía nada y notified es false; un fallo del correo no pierde la decisión", async () => {
    const d = await crear({ abusoInfantil: true, nombre: null, correo: null });
    const r = await decidir(d.id, { status: "resolved", decision: DECISION });
    expect(r.cuerpo.notified).toBe(false);
    expect(correos).toHaveLength(0);
    srv.correo = {
      enviar: async () => {
        throw new Error("caído");
      },
    };
    const d2 = await crear();
    const r2 = await decidir(d2.id, { status: "resolved", decision: DECISION });
    expect([r2.status, r2.cuerpo.notified]).toEqual([200, false]);
    expect((await bd.select().from(denuncias).where(eq(denuncias.id, d2.id)))[0]?.estado).toBe(
      "resolved",
    );
  });
});

describe("acceso", () => {
  it("sin sesión 401; una persona normal 403", async () => {
    const d = await crear();
    expect((await new ClientePrueba(srv).pedir("GET /admin/abuse-reports")).status).toBe(401);
    const abierta = crearAuth({
      bd,
      secreto: SECRETO_PRUEBA,
      urlBase: ORIGEN,
      permitirAltas: true,
    });
    const alta = await abierta.api.signUpEmail({
      body: { email: "ana@ejemplo.com", password: CLAVE_PRUEBA, name: "Ana" },
    });
    await bd.delete(session).where(eq(session.userId, alta.user.id));
    const ana = new ClientePrueba(srv);
    await ana.pedir("POST /auth/login", { email: "ana@ejemplo.com", password: CLAVE_PRUEBA });
    expect((await ana.pedir("GET /admin/abuse-reports")).status).toBe(403);
    expect(
      (
        await ana.pedir(
          "PATCH /admin/abuse-reports/:id",
          { status: "under_review" },
          { params: { id: d.id } },
        )
      ).status,
    ).toBe(403);
  });
});
