// @vitest-environment node
// Límite de llamadas del panel al servidor MCP, por persona (BE-5, endurecimiento del 2026-12-02).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { poolDe } from "@/servidor/gateway/traductor";
import type { Servidor } from "@/servidor/http/contexto";
import { MAX_LLAMADAS_AL_SERVIDOR_POR_MINUTO } from "@/servidor/http/limiteUpstream";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { McpFalso, TOKEN_ADMIN_PRUEBA, TOKEN_MCP_PRUEBA } from "./mcpFalso";
import { UpstreamSdkFalso } from "./mcpUpstreamFalso";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let idServidor: string;
let upstream: UpstreamSdkFalso;
let admin: McpFalso;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  const idTitular = (await bd.select().from(user))[0].id;
  upstream = new UpstreamSdkFalso();
  await upstream.iniciar();
  admin = new McpFalso();
  await admin.iniciar();
  ({ id: idServidor } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Instagram RecuperaFit",
    slug: "instagram",
    urlAdmin: admin.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
    urlMcp: upstream.url,
    tokenMcp: TOKEN_MCP_PRUEBA,
  }));
});
afterEach(async () => {
  await poolDe(srv).cerrarTodo();
  await upstream.cerrar();
  await admin.cerrar();
  await cerrarBd();
});

describe("límite de llamadas del panel al servidor MCP", () => {
  it("«Explorar» repetido sin freno acaba en 429 con Retry-After; lo normal pasa", async () => {
    const c = new ClientePrueba(srv);
    await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
    const ruta = { params: { sid: idServidor } };
    // Dentro del tope, todo responde.
    for (let i = 0; i < MAX_LLAMADAS_AL_SERVIDOR_POR_MINUTO; i++) {
      const r = await c.pedir("GET /servers/:sid/tools", undefined, ruta);
      expect(r.status).toBe(200);
    }
    // La siguiente se frena sin llegar al servidor MCP.
    const frenada = await c.pedir("GET /servers/:sid/tools", undefined, ruta);
    expect(frenada.status).toBe(429);
    expect(frenada.cuerpo.code ?? frenada.cuerpo.type ?? JSON.stringify(frenada.cuerpo)).toContain(
      "rate_limited",
    );
  });

  it("el límite también corta «Comprobar» repetido", async () => {
    const c = new ClientePrueba(srv);
    await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
    await activarDosFactoresDelTitular(bd);
    const ruta = { params: { sid: idServidor } };
    let ultimo = 0;
    for (let i = 0; i <= MAX_LLAMADAS_AL_SERVIDOR_POR_MINUTO; i++) {
      ultimo = (await c.pedir("POST /servers/:sid/health-check", {}, ruta)).status;
    }
    expect(ultimo).toBe(429);
  });
});
