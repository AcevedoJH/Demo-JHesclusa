// @vitest-environment node
// BE-16 b5: una cuenta suspendida o bloqueada PUEDE entrar, ve su motivo y da su versión, y NADA más.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import { auditoria, declaracionesCuenta, session } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { RUTAS } from "@/servidor/http/rutas";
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
let clienteAna: ClientePrueba;
const CORREO_ANA = "ana@ejemplo.com";
const NOTA = "NOTA-INTERNA-SOLO-PARA-EL-TITULAR";
const EXPL = "Hemos comprobado contenido que incumple las Condiciones de uso.";
const TEXTO =
  "Creo que ha sido un error: esa imagen era de mi propio negocio y la puedo demostrar.";

async function entrarComo(correo: string): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  expect(
    (await c.pedir("POST /auth/login", { email: correo, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
  return c;
}
async function medida(accion: "suspend" | "reactivate" | "block", cuerpo: unknown) {
  await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
  return titular.pedir(
    `POST /admin/users/:id/${accion}` as "POST /admin/users/:id/suspend",
    cuerpo,
    { params: { id: ana } },
  );
}
const susp = () => ({ category: "third_data", explanation: EXPL, internal_note: NOTA });

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  titular = await entrarComo(CORREO_TITULAR);
  await activarDosFactoresDelTitular(bd);
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  ana = (
    await abierta.api.signUpEmail({
      body: { email: CORREO_ANA, password: CLAVE_PRUEBA, name: "Ana" },
    })
  ).user.id;
  await bd.delete(session).where(eq(session.userId, ana));
  clienteAna = await entrarComo(CORREO_ANA);
});
afterEach(() => cerrarBd());

describe("cuenta activa", () => {
  it("su estado es «active» y no puede enviar declaraciones", async () => {
    const r = await clienteAna.pedir("GET /account/status");
    expect(r).toMatchObject({ status: 200, cuerpo: { status: "active", warnings: 0 } });
    const d = await clienteAna.pedir("POST /account/statement", { text: TEXTO });
    expect([d.status, d.cuerpo.code]).toEqual([409, "not_suspended"]);
  });

  it("sin sesión: 401", async () => {
    expect((await new ClientePrueba(srv).pedir("GET /account/status")).status).toBe(401);
    expect(
      (await new ClientePrueba(srv).pedir("POST /account/statement", { text: TEXTO })).status,
    ).toBe(401);
  });
});

describe("cuenta suspendida: ve su motivo, da su versión y nada más", () => {
  beforeEach(async () => {
    expect((await medida("suspend", susp())).status).toBe(200);
    // La suspensión cierra sus sesiones; entra de nuevo (el acceso SÍ se permite).
    clienteAna = await entrarComo(CORREO_ANA);
  });

  it("GET /account/status: categoría, explicación, «decide una persona» y NUNCA la nota interna", async () => {
    const r = await clienteAna.pedir("GET /account/status");
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({
      status: "suspended",
      measure: {
        type: "suspend",
        category: "third_data",
        explanation: EXPL,
        decided_by_person: true,
      },
      statements: [],
      can_submit_statement: true,
      statements_max: 3,
    });
    expect(JSON.stringify(r.cuerpo)).not.toContain(NOTA);
  });

  it("puede ver quién es (GET /me) y cerrar sesión", async () => {
    expect((await clienteAna.pedir("GET /me")).status).toBe(200);
    expect((await clienteAna.pedir("POST /auth/logout")).status).toBe(204);
  });

  it("TODO lo demás de la API da 403 account_suspended (se recorre la tabla de rutas entera)", async () => {
    const PERMITIDAS = new Set([
      "GET /csrf",
      "POST /auth/login",
      // Públicas (antes de tener cuenta): no dependen de la sesión.
      "POST /auth/invitation/validate",
      "POST /auth/register",
      "POST /auth/verify-email",
      "POST /auth/password/forgot",
      "POST /auth/password/reset",
      "POST /auth/email-change/confirm",
      "POST /auth/email-change/revert",
      "POST /auth/recovery-email/confirm",
      "POST /internal/forms",
      // Acceso con proveedor externo (BE-15): son previas a la sesión, como el login con contraseña;
      // la cuenta suspendida SÍ puede entrar (y ver su motivo). Lo demás (vincular/desvincular) da 403.
      "GET /auth/social/providers",
      "POST /auth/social/start",
      "GET /auth/social/callback/:proveedor",
      "GET /auth/social/identity",
      "POST /auth/login/2fa",
      "POST /auth/login/2fa/email/send",
      "POST /auth/logout",
      "GET /me",
      "GET /me/export", // derecho de acceso: también con la cuenta suspendida (doc 10 §9)
      "GET /account/status",
      "POST /account/statement",
    ]);
    const params = { id: ana, sid: "x", host: "x" };
    const fallos: string[] = [];
    for (const clave of Object.keys(RUTAS) as (keyof typeof RUTAS)[]) {
      if (PERMITIDAS.has(clave)) continue;
      const r = await clienteAna.pedir(clave, clave.startsWith("GET ") ? undefined : {}, {
        params,
        crudo: true,
      });
      if (r.status !== 403) fallos.push(`${clave} → ${r.status}`);
      else {
        const c = (await r.respuesta!.json()) as { code?: string };
        if (c.code !== "account_suspended") fallos.push(`${clave} → 403 ${c.code}`);
      }
    }
    expect(fallos).toEqual([]);
  });

  it("la declaración: 422 si es corta o trae campos de más, 201 si vale", async () => {
    expect((await clienteAna.pedir("POST /account/statement", { text: "corto" })).status).toBe(422);
    expect(
      (await clienteAna.pedir("POST /account/statement", { text: TEXTO, extra: 1 })).status,
    ).toBe(422);
    expect(
      (await clienteAna.pedir("POST /account/statement", { text: "x".repeat(2001) })).status,
    ).toBe(422);
    const ok = await clienteAna.pedir("POST /account/statement", { text: `  ${TEXTO}  ` });
    expect(ok.status).toBe(201);
    const st = (await clienteAna.pedir("GET /account/status")).cuerpo;
    expect(st.statements).toHaveLength(1);
    expect(st.statements[0].text).toBe(TEXTO); // sin los espacios sobrantes
  });

  it("como mucho 3 por medida (409 limit_reached) y la auditoría no guarda el texto", async () => {
    for (let i = 0; i < 3; i++)
      expect((await clienteAna.pedir("POST /account/statement", { text: TEXTO })).status).toBe(201);
    const cuarta = await clienteAna.pedir("POST /account/statement", { text: TEXTO });
    expect([cuarta.status, cuarta.cuerpo.code]).toEqual([409, "limit_reached"]);
    expect((await clienteAna.pedir("GET /account/status")).cuerpo.can_submit_statement).toBe(false);
    const acciones = (await bd.select().from(auditoria)).filter(
      (a) => a.accion === "cuenta.declaracion",
    );
    expect(acciones).toHaveLength(3);
    expect(JSON.stringify(acciones)).not.toContain("negocio");
  });

  it("tres a la vez: no se supera el máximo", async () => {
    const r = await Promise.all(
      Array.from({ length: 5 }, () => clienteAna.pedir("POST /account/statement", { text: TEXTO })),
    );
    expect(r.filter((x) => x.status === 201)).toHaveLength(3);
    expect(await bd.select().from(declaracionesCuenta)).toHaveLength(3);
  });

  it("el titular las ve en la ficha de la persona", async () => {
    await clienteAna.pedir("POST /account/statement", { text: TEXTO });
    const r = await titular.pedir("GET /admin/users/:id", undefined, { params: { id: ana } });
    expect(r.cuerpo.statements).toHaveLength(1);
    expect(r.cuerpo.statements[0].text).toBe(TEXTO);
  });

  it("al reactivar, todo vuelve a funcionar y deja de poder declarar", async () => {
    await clienteAna.pedir("POST /account/statement", { text: TEXTO });
    expect((await medida("reactivate", { outcome: "clear", explanation: EXPL })).status).toBe(200);
    expect((await clienteAna.pedir("GET /notices")).status).toBe(200);
    expect((await clienteAna.pedir("GET /account/status")).cuerpo.status).toBe("active");
    expect((await clienteAna.pedir("POST /account/statement", { text: TEXTO })).status).toBe(409);
  });

  it("un bloqueo también muestra su motivo y admite declaración (apelación)", async () => {
    await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const b = await titular.pedir(
      "POST /admin/users/:id/block",
      {
        category: "third_data",
        explanation: "Bloqueo tras revisar el caso.",
        confirm_email: CORREO_ANA,
      },
      { params: { id: ana } },
    );
    expect(b.status).toBe(200);
    clienteAna = await entrarComo(CORREO_ANA);
    const r = await clienteAna.pedir("GET /account/status");
    expect(r.cuerpo).toMatchObject({ status: "blocked", measure: { type: "block" } });
    expect((await clienteAna.pedir("POST /account/statement", { text: TEXTO })).status).toBe(201);
    expect((await clienteAna.pedir("GET /servers")).status).toBe(403);
  });
});

describe("las declaraciones son de cada persona", () => {
  it("una persona suspendida no ve las declaraciones de otra", async () => {
    const abierta = crearAuth({
      bd,
      secreto: SECRETO_PRUEBA,
      urlBase: ORIGEN,
      permitirAltas: true,
    });
    const bea = (
      await abierta.api.signUpEmail({
        body: { email: "bea@ejemplo.com", password: CLAVE_PRUEBA, name: "Bea" },
      })
    ).user.id;
    await bd.delete(session).where(eq(session.userId, bea));
    await medida("suspend", susp());
    await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    await titular.pedir("POST /admin/users/:id/suspend", susp(), { params: { id: bea } });
    const a = await entrarComo(CORREO_ANA);
    const b = await entrarComo("bea@ejemplo.com");
    await a.pedir("POST /account/statement", { text: TEXTO });
    expect((await b.pedir("GET /account/status")).cuerpo.statements).toEqual([]);
  });
});
