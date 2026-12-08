// @vitest-environment node
// Control del titular sobre los servidores externos (BE-6, paso 6.8): desactivar uno para todos, bloquear un dominio
// y cuentas suspendidas. Todo surte efecto al instante en el gateway, en «Explorar», en la salud y en la reconfirmación.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { VERSION_ACTUAL_DECLARACION } from "@/contenido/declaracionConfianza";
import {
  actividadGateway,
  auditoria,
  hostsBloqueados,
  servidoresMcp,
  tokensGateway,
  user,
} from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { huellaTexto } from "@/servidor/confianza/texto";
import { fijarLimitadorExternos, pasarelaMcp } from "@/servidor/gateway/pasarela";
import { LimitadorGateway } from "@/servidor/gateway/limite";
import { generarToken, huellaDe } from "@/servidor/gateway/tokens";
import { poolDe } from "@/servidor/gateway/traductor";
import type { Servidor } from "@/servidor/http/contexto";
import { normalizarDominio } from "@/servidor/http/manejadoresControlExternos";
import { comprobarServidor, comprobarTodos } from "@/servidor/mcp/salud";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
} from "./ayudasHttp";
import { McpExternoFalso, TOKEN_EXTERNO_PRUEBA } from "./mcpExternoFalso";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let idTitular: string;
let ext: McpExternoFalso;
let panel: ClientePrueba;
let sid: string;
const herr = (name: string) => ({ name, description: "", inputSchema: { type: "object" } });
const ruta = () => ({ params: { sid } });

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  idTitular = (await bd.select().from(user))[0].id;
  ext = new McpExternoFalso();
  ext.herramientas = [herr("leer")];
  srv.fetchExterno = ext.fetch;
  panel = new ClientePrueba(srv);
  await panel.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  await panel.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
  const r = await panel.pedir("POST /servers", {
    origin: "external",
    name: "Mis notas",
    url: "https://mcp.notas-ejemplo.com/mcp",
    token: TOKEN_EXTERNO_PRUEBA,
    trust_declaration: {
      accepted: true,
      version: VERSION_ACTUAL_DECLARACION,
      language: "es",
      sha256: huellaTexto("es"),
    },
  });
  expect(r.status).toBe(201);
  sid = r.cuerpo.id;
});
afterEach(async () => {
  await poolDe(srv).cerrarTodo();
  await cerrarBd();
});

const fila = async () =>
  (await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, sid)))[0];
const acciones = async () => (await bd.select().from(auditoria)).map((a) => a.accion);
async function llamarGateway(): Promise<Response> {
  const token = generarToken();
  await bd
    .insert(tokensGateway)
    .values({ propietario: idTitular, nombre: "p", huella: huellaDe(token), todos: true });
  return pasarelaMcp(
    new Request(`${ORIGEN}/mcp/mis-notas`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: "{}",
    }),
    srv,
    "mis-notas",
  );
}

describe("normalizarDominio", () => {
  it.each([
    ["Ejemplo.COM", "ejemplo.com"],
    ["  mcp.ejemplo.com. ", "mcp.ejemplo.com"],
  ])("%s → %s", (e, s) => expect(normalizarDominio(e)).toBe(s));
  it.each([
    "",
    "localhost",
    "10.0.0.1",
    "https://ejemplo.com",
    "ejemplo.com/ruta",
    "ejemplo.com:443",
    "a b.com",
    "-x.com",
    "*.ejemplo.com",
  ])("rechaza %j", (e) => expect(normalizarDominio(e)).toBeNull());
});

describe("solo el titular", () => {
  it("un delegado o una persona normal reciben 403 en todo el control", async () => {
    await bd.update(user).set({ rol: "admin" }).where(eq(user.id, idTitular));
    for (const [clave, cuerpo, params] of [
      ["GET /admin/external-servers", undefined, undefined],
      ["POST /admin/external-servers/:sid/disable", {}, ruta()],
      ["GET /admin/blocked-hosts", undefined, undefined],
      ["POST /admin/blocked-hosts", { host: "x.com" }, undefined],
      ["DELETE /admin/blocked-hosts/:host", undefined, { params: { host: "x.com" } }],
    ] as const) {
      const r = await panel.pedir(clave, cuerpo, params);
      expect([clave, r.status]).toEqual([clave, 403]);
    }
    expect((await fila()).desactivadoPorTitular).toBe(false);
  });

  it("sin sesión, 401", async () => {
    const anonimo = new ClientePrueba(srv);
    expect((await anonimo.pedir("GET /admin/external-servers")).status).toBe(401);
  });
});

describe("listar los externos de todos", () => {
  it("incluye los de otras personas con su correo, y el estado de bloqueo", async () => {
    await bd.insert(user).values({
      id: "otra",
      name: "Otra",
      email: "otra@ejemplo.com",
      emailVerified: true,
      rol: "user",
    });
    const f = await fila();
    const otroId = crypto.randomUUID();
    await bd
      .insert(servidoresMcp)
      .values({ ...f, id: otroId, slug: "de-otra", propietario: "otra", host: "mcp.otra.com" });
    await panel.pedir("POST /admin/blocked-hosts", { host: "otra.com", reason: "spam" });
    const r = await panel.pedir("GET /admin/external-servers");
    expect(r.status).toBe(200);
    const por = Object.fromEntries(r.cuerpo.items.map((i: { id: string }) => [i.id, i])) as Record<
      string,
      { owner_email: string; host_blocked: boolean }
    >;
    expect(por[sid]).toMatchObject({ owner_email: CORREO_TITULAR, host_blocked: false });
    expect(por[otroId]).toMatchObject({ owner_email: "otra@ejemplo.com", host_blocked: true });
  });
});

describe("desactivar un servidor para todos", () => {
  it("el gateway lo rechaza (403 server_disabled), queda en Actividad y se puede reactivar", async () => {
    expect((await llamarGateway()).status).not.toBe(403);
    const r = await panel.pedir(
      "POST /admin/external-servers/:sid/disable",
      { reason: "abuso" },
      ruta(),
    );
    expect(r.status).toBe(200);
    expect(r.cuerpo.disabled_by_owner).toBe(true);
    const g = await llamarGateway();
    expect(g.status).toBe(403);
    expect((await g.json()).code).toBe("server_disabled");
    expect((await bd.select().from(actividadGateway)).map((a) => a.codigo)).toContain(
      "server_disabled",
    );
    expect(await acciones()).toContain("servidor.desactivar_titular");

    await panel.pedir("POST /admin/external-servers/:sid/enable", {}, ruta());
    expect((await llamarGateway()).status).not.toBe(403);
    expect(await acciones()).toContain("servidor.activar_titular");
  });

  it("«Explorar», «Comprobar», «Conectar» y la reconfirmación dan 403 server_disabled; quitarlo sí se puede", async () => {
    await panel.pedir("POST /admin/external-servers/:sid/disable", {}, ruta());
    for (const clave of [
      "GET /servers/:sid/tools",
      "POST /servers/:sid/health-check",
      "GET /servers/:sid/reconfirmation",
    ] as const) {
      const r = await panel.pedir(clave, clave.startsWith("POST") ? {} : undefined, ruta());
      expect([clave, r.status, r.cuerpo?.code]).toEqual([clave, 403, "server_disabled"]);
    }
    await panel.pedir("POST /servers/:sid/disconnect", {}, ruta());
    expect((await panel.pedir("POST /servers/:sid/connect", {}, ruta())).status).toBe(403);
    const lista = await panel.pedir("GET /servers");
    expect(lista.cuerpo.items[0]).toMatchObject({ disabled_by_owner: true });
  });

  it("la salud periódica no lo molesta", async () => {
    await panel.pedir("POST /admin/external-servers/:sid/disable", {}, ruta());
    ext.llamadas.length = 0;
    await comprobarTodos(srv, Date.now());
    expect(ext.llamadas).toHaveLength(0);
  });

  it("un servidor que no existe o que no es externo da 404", async () => {
    const r = await panel.pedir(
      "POST /admin/external-servers/:sid/disable",
      {},
      { params: { sid: "nada" } },
    );
    expect(r.status).toBe(404);
  });
});

describe("bloquear un dominio", () => {
  it("valida el dominio, no admite repetidos y bloquea también los subdominios", async () => {
    expect((await panel.pedir("POST /admin/blocked-hosts", { host: "10.0.0.1" })).status).toBe(422);
    const ok = await panel.pedir("POST /admin/blocked-hosts", {
      host: "Notas-Ejemplo.com",
      reason: "malicioso",
    });
    expect(ok.status).toBe(201);
    expect(ok.cuerpo).toMatchObject({ host: "notas-ejemplo.com", affected_servers: 1 });
    expect(
      (await panel.pedir("POST /admin/blocked-hosts", { host: "notas-ejemplo.com" })).status,
    ).toBe(409);
    expect(await acciones()).toContain("host.bloquear");
    const lista = await panel.pedir("GET /admin/blocked-hosts");
    expect(lista.cuerpo.items).toEqual([
      { host: "notas-ejemplo.com", reason: "malicioso", created_at: expect.any(String) },
    ]);
  });

  it("el gateway, Explorar y el alta lo rechazan con host_blocked; la API lo marca", async () => {
    await panel.pedir("POST /admin/blocked-hosts", { host: "notas-ejemplo.com" });
    const g = await llamarGateway();
    expect(g.status).toBe(403);
    expect((await g.json()).code).toBe("host_blocked");
    const t = await panel.pedir("GET /servers/:sid/tools", undefined, ruta());
    expect([t.status, t.cuerpo.code]).toEqual([403, "host_blocked"]);
    expect((await panel.pedir("GET /servers/:sid", undefined, ruta())).cuerpo.host_blocked).toBe(
      true,
    );
    await panel.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const alta = await panel.pedir("POST /servers", {
      origin: "external",
      name: "Otro",
      url: "https://otro.notas-ejemplo.com/mcp",
      token: TOKEN_EXTERNO_PRUEBA,
      trust_declaration: {
        accepted: true,
        version: VERSION_ACTUAL_DECLARACION,
        language: "es",
        sha256: huellaTexto("es"),
      },
    });
    expect(alta.status).toBe(422);
  });

  it("al desbloquear vuelve a funcionar", async () => {
    await panel.pedir("POST /admin/blocked-hosts", { host: "notas-ejemplo.com" });
    const d = await panel.pedir("DELETE /admin/blocked-hosts/:host", undefined, {
      params: { host: "notas-ejemplo.com" },
    });
    expect(d.status).toBe(204);
    expect(await bd.select().from(hostsBloqueados)).toHaveLength(0);
    expect((await llamarGateway()).status).not.toBe(403);
    expect(await acciones()).toContain("host.desbloquear");
    expect(
      (
        await panel.pedir("DELETE /admin/blocked-hosts/:host", undefined, {
          params: { host: "notas-ejemplo.com" },
        })
      ).status,
    ).toBe(404);
  });
});

describe("cuentas suspendidas", () => {
  it("sus tokens dejan de servir (403 account_suspended) y la salud no llama a sus externos", async () => {
    await bd
      .update(user)
      .set({ estado: "suspended", suspendidoEn: new Date() })
      .where(eq(user.id, idTitular));
    const g = await llamarGateway();
    expect(g.status).toBe(403);
    expect((await g.json()).code).toBe("account_suspended");
    ext.llamadas.length = 0;
    await comprobarTodos(srv, Date.now());
    expect(ext.llamadas).toHaveLength(0);
    // Al levantar la suspensión todo vuelve.
    await bd
      .update(user)
      .set({ estado: "active", suspendidoEn: null })
      .where(eq(user.id, idTitular));
    expect((await llamarGateway()).status).not.toBe(403);
    void comprobarServidor;
  });
});

describe("tope por persona hacia externos (6.9)", () => {
  it("suma todos sus tokens: pasado el tope, 429 con Retry-After y queda en Actividad una sola vez", async () => {
    fijarLimitadorExternos(srv, new LimitadorGateway(2));
    // Tres tokens distintos de la misma persona: cada uno tendría su propio cupo de 120, pero el tope es por persona.
    const estados: number[] = [];
    for (let i = 0; i < 4; i++) estados.push((await llamarGateway()).status);
    expect(estados.slice(0, 2).every((e) => e !== 429)).toBe(true);
    expect(estados.slice(2)).toEqual([429, 429]);
    const ultima = await llamarGateway();
    expect(ultima.headers.get("retry-after")).toMatch(/^\d+$/);
    const limitadas = (await bd.select().from(actividadGateway)).filter(
      (a) => a.resultado === "limitado",
    );
    expect(limitadas).toHaveLength(1);
  });

  it("los servidores de la plataforma no cuentan para ese tope", async () => {
    fijarLimitadorExternos(srv, new LimitadorGateway(1));
    const f = await fila();
    await bd.update(servidoresMcp).set({ origen: "platform" }).where(eq(servidoresMcp.id, f.id));
    const estados: number[] = [];
    for (let i = 0; i < 3; i++) estados.push((await llamarGateway()).status);
    expect(estados).not.toContain(429);
  });
});
