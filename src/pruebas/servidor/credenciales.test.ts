// @vitest-environment node
// Pestaña «Ajustes» del servidor (BE-5, paso 5.8): rotar las credenciales cifradas y anotar la fecha de emisión del
// token de Instagram sin usar la terminal.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, servidoresMcp, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { contextoTokenAdmin, contextoTokenMcp } from "@/servidor/http/manejadoresCola";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { McpFalso, TOKEN_ADMIN_PRUEBA, TOKEN_MCP_PRUEBA } from "./mcpFalso";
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
let mcp: McpFalso;
let idServidor: string;

const NUEVO_ADMIN = "n".repeat(40);
const NUEVO_MCP = "p".repeat(40);

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  mcp = new McpFalso();
  await mcp.iniciar();
  const idTitular = (await bd.select().from(user))[0].id;
  ({ id: idServidor } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Instagram RecuperaFit",
    slug: "instagram",
    urlAdmin: mcp.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
    urlMcp: mcp.url,
    tokenMcp: TOKEN_MCP_PRUEBA,
  }));
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

async function entrar(confirmar = true): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  if (confirmar) await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
  return c;
}
const ruta = () => ({ params: { sid: idServidor } });
const fila = async () =>
  (await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor)))[0];

describe("PUT /servers/:sid/credentials", () => {
  it("rota el token de administración: lo comprueba antes, lo guarda cifrado y no lo devuelve", async () => {
    const c = await entrar();
    mcp.token = NUEVO_ADMIN; // el servidor ya usa el nuevo
    const antes = await fila();
    const r = await c.pedir("PUT /servers/:sid/credentials", { admin_token: NUEVO_ADMIN }, ruta());
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.cuerpo)).not.toContain(NUEVO_ADMIN);
    const despues = await fila();
    expect(despues.version).toBe(antes.version + 1);
    expect(despues.tokenAdminCifrado).not.toContain(NUEVO_ADMIN);
    expect(
      srv.boveda.descifrar(despues.tokenAdminCifrado ?? "", contextoTokenAdmin(idServidor)),
    ).toBe(NUEVO_ADMIN);
    // El del MCP no se tocó.
    expect(despues.tokenMcpCifrado).toBe(antes.tokenMcpCifrado);
    const a = (await bd.select().from(auditoria)).find((f) => f.accion === "servidor.credenciales");
    expect(a?.detalles).toEqual({ campos: ["admin_token"] });
    expect(JSON.stringify(a)).not.toContain(NUEVO_ADMIN);
  });

  it("rota el token del MCP y los dos a la vez", async () => {
    const c = await entrar();
    mcp.token = NUEVO_ADMIN;
    mcp.tokenMcp = NUEVO_MCP;
    const r = await c.pedir(
      "PUT /servers/:sid/credentials",
      { admin_token: NUEVO_ADMIN, mcp_token: NUEVO_MCP },
      ruta(),
    );
    expect(r.status).toBe(200);
    const f = await fila();
    expect(srv.boveda.descifrar(f.tokenMcpCifrado!, contextoTokenMcp(idServidor))).toBe(NUEVO_MCP);
  });

  it("un token que el servidor rechaza no se guarda y dice cuál falla", async () => {
    const c = await entrar();
    const antes = await fila();
    const a = await c.pedir("PUT /servers/:sid/credentials", { admin_token: NUEVO_ADMIN }, ruta());
    expect([a.status, a.cuerpo.code]).toEqual([422, "server_check_failed"]);
    expect(a.cuerpo.errors[0]).toMatchObject({ field: "admin_token", code: "token_rejected" });
    const b = await c.pedir("PUT /servers/:sid/credentials", { mcp_token: NUEVO_MCP }, ruta());
    expect(b.cuerpo.errors[0]).toMatchObject({ field: "mcp_token" });
    expect(await fila()).toEqual(antes);
  });

  it("valida: cortos, iguales entre sí, vacío, campos desconocidos", async () => {
    const c = await entrar();
    const corto = await c.pedir("PUT /servers/:sid/credentials", { admin_token: "corto" }, ruta());
    expect([corto.status, corto.cuerpo.errors[0]]).toEqual([
      422,
      { field: "admin_token", code: "too_short" },
    ]);
    // El nuevo del MCP no puede ser igual al de administración vigente.
    const igual = await c.pedir(
      "PUT /servers/:sid/credentials",
      { mcp_token: TOKEN_ADMIN_PRUEBA },
      ruta(),
    );
    expect(igual.cuerpo.errors[0]).toEqual({ field: "mcp_token", code: "same" });
    expect((await c.pedir("PUT /servers/:sid/credentials", {}, ruta())).status).toBe(422);
    expect(
      (await c.pedir("PUT /servers/:sid/credentials", { admin_token: NUEVO_ADMIN, x: 1 }, ruta()))
        .status,
    ).toBe(422);
  });

  it("exige contraseña reciente, 2FA y ser titular; un servidor ajeno da 404", async () => {
    const sinConfirmar = await entrar(false);
    const r = await sinConfirmar.pedir(
      "PUT /servers/:sid/credentials",
      { admin_token: NUEVO_ADMIN },
      ruta(),
    );
    expect([r.status, r.cuerpo.code]).toEqual([403, "reauth_required"]);
    await sinConfirmar.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const c = sinConfirmar;
    const ajeno = await c.pedir(
      "PUT /servers/:sid/credentials",
      { admin_token: NUEVO_ADMIN },
      { params: { sid: "no-es-un-id" } },
    );
    expect(ajeno.status).toBe(404);
  });
});

describe("PATCH /servers/:sid · fecha de emisión del token", () => {
  const hoy = () => new Date().toISOString().slice(0, 10);

  it("anota la fecha, la devuelve con los días que quedan y la puede borrar", async () => {
    const c = await entrar();
    const v = (await fila()).version;
    const r = await c.pedir(
      "PATCH /servers/:sid",
      { token_issued_on: hoy() },
      { ...ruta(), version: v },
    );
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ token_issued_on: hoy(), token_days_left: 60 });
    const b = await c.pedir(
      "PATCH /servers/:sid",
      { token_issued_on: null },
      { ...ruta(), version: v + 1 },
    );
    expect(b.cuerpo).toMatchObject({ token_issued_on: null, token_days_left: null });
  });

  it("rechaza fechas inventadas o futuras", async () => {
    const c = await entrar();
    const v = (await fila()).version;
    for (const f of ["2026-13-45", "ayer", "2099-01-01"]) {
      const r = await c.pedir(
        "PATCH /servers/:sid",
        { token_issued_on: f },
        { ...ruta(), version: v },
      );
      expect([r.status, r.cuerpo.errors?.[0]?.field]).toEqual([422, "token_issued_on"]);
    }
  });
});
