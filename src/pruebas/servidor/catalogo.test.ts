// @vitest-environment node
// F6 · 6.3: `GET /catalog` y `POST /catalog/:id/activate` (alta de servidores multiuso desde el catálogo).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { user } from "@/servidor/bd/esquema";
import { servidoresMcp } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { registrarServicioMcp, SLUG_MULTIUSO } from "@/servidor/mcp/servicioMcp";
import { sql } from "drizzle-orm";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
} from "./ayudasHttp";
import { MAESTRO_PRUEBA, McpMultiusoFalso } from "./mcpMultiusoFalso";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let mcp: McpMultiusoFalso;
let c: ClientePrueba;

async function darDeAltaElServicio() {
  await registrarServicioMcp(bd, srv.boveda, {
    slug: SLUG_MULTIUSO,
    urlAdmin: mcp.url,
    urlMcp: "http://multipurpose-mcp:3000",
    secretoMaestro: MAESTRO_PRUEBA,
  });
}

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  mcp = new McpMultiusoFalso();
  mcp.perfilesUnicos = true;
  await mcp.iniciar();
  c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

const activar = (cuerpo: unknown, id = "multiuso") =>
  c.pedir("POST /catalog/:id/activate", cuerpo, { params: { id } });
const servidoresDeLaBd = () => bd.select().from(servidoresMcp);

describe("GET /catalog", () => {
  it("sin el servicio del MCP dado de alta no ofrece nada que activar", async () => {
    const r = await c.pedir("GET /catalog");
    expect([r.status, r.cuerpo.sections]).toEqual([200, []]);
  });

  it("ofrece el servidor multiuso y pasa a «activado» cuando la persona tiene alguno", async () => {
    await darDeAltaElServicio();
    const antes = await c.pedir("GET /catalog");
    const item = (antes.cuerpo.sections as { servers: Record<string, unknown>[] }[])[0]!
      .servers[0]!;
    expect(item).toMatchObject({ id: "multiuso", activated: false, configurable: true });
    expect(item.example).toBe(false);
    await activar({ name: "Tienda" });
    const despues = await c.pedir("GET /catalog");
    expect(
      (despues.cuerpo.sections as { servers: { activated: boolean }[] }[])[0]!.servers[0]!
        .activated,
    ).toBe(true);
  });

  it("exige sesión", async () => {
    const anonimo = new ClientePrueba(srv);
    expect((await anonimo.pedir("GET /catalog")).status).toBe(401);
  });
});

describe("POST /catalog/:id/activate", () => {
  beforeEach(darDeAltaElServicio);

  it("crea un servidor multiuso nuevo (perfil en el MCP) y no devuelve ningún secreto", async () => {
    const r = await activar({ name: "  Tienda online " });
    expect(r.status).toBe(201);
    expect(r.cuerpo).toMatchObject({
      name: "Tienda online",
      origin: "platform",
      type: "multipurpose",
      category: "otros",
      connected: true,
    });
    // (Los campos de caducidad del token de Instagram llevan «token» en su nombre y no son secretos.)
    const sinCaducidad = JSON.stringify(r.cuerpo).replace(
      /"token_(issued_on|valid_days|warning_days|days_left)"/g,
      '"caducidad"',
    );
    expect(sinCaducidad).not.toMatch(/token|mpm_|prf_|multipurpose-mcp/i);
    expect(mcp.perfilesVivos.size).toBe(1);
    const [fila] = await servidoresDeLaBd();
    expect(fila!.tokenMcpCifrado).not.toContain("mpm_");
  });

  it("se puede repetir con otro nombre (dos negocios), pero no con el mismo ni aunque cambien las mayúsculas", async () => {
    expect((await activar({ name: "Tienda" })).status).toBe(201);
    expect((await activar({ name: "Blog" })).status).toBe(201);
    const repetido = await activar({ name: "TIENDA" });
    expect([repetido.status, repetido.cuerpo.code]).toEqual([409, "already_exists"]);
    expect(await servidoresDeLaBd()).toHaveLength(2);
    expect(mcp.perfilesVivos.size).toBe(2);
  });

  it.each([
    ["sin cuerpo", {}],
    ["nombre vacío", { name: "  " }],
    ["nombre de 41 caracteres", { name: "x".repeat(41) }],
    ["nombre con caracteres de control", { name: "a\u0000b" }],
    ["campo de más", { name: "Tienda", origin: "external" }],
    ["nombre que no es texto", { name: 5 }],
  ])("rechaza con 422 y no crea nada: %s", async (_c, cuerpo) => {
    const r = await activar(cuerpo);
    expect(r.status).toBe(422);
    expect(await servidoresDeLaBd()).toHaveLength(0);
    expect(mcp.perfilesVivos.size).toBe(0);
  });

  it("un id del catálogo que no existe da 404", async () => {
    expect((await activar({ name: "Tienda" }, "otro")).status).toBe(404);
  });

  it("si el MCP no contesta: 502 y no queda nada a medias", async () => {
    await mcp.cerrar();
    const r = await activar({ name: "Tienda" });
    expect(r.status).toBe(502);
    expect(await servidoresDeLaBd()).toHaveLength(0);
    mcp = new McpMultiusoFalso();
    await mcp.iniciar();
  });

  it("sin el servicio dado de alta: 503", async () => {
    await bd.execute(sql`DELETE FROM servicios_mcp`);
    const r = await activar({ name: "Tienda" });
    expect(r.status).toBe(503);
  });

  it("deja rastro en la auditoría sin secretos y exige sesión", async () => {
    await activar({ name: "Tienda" });
    const filas = await bd.execute(sql`SELECT accion, detalles FROM auditoria`);
    const texto = JSON.stringify(filas);
    expect(texto).toContain("servidor.registrar");
    expect(texto).toContain("catalogo");
    expect(texto).not.toMatch(/mpm_|prf_/);
    const anonimo = new ClientePrueba(srv);
    expect(
      (
        await anonimo.pedir(
          "POST /catalog/:id/activate",
          { name: "x" },
          { params: { id: "multiuso" } },
        )
      ).status,
    ).toBe(401);
  });

  it("una cuenta suspendida no puede crear servidores nuevos", async () => {
    const [titular] = await bd.select().from(user);
    await bd.execute(sql`SELECT set_config('jah.moderacion','on',false)`);
    await bd.execute(
      sql`UPDATE "user" SET estado = 'suspended', suspendido_en = now() WHERE id = ${titular!.id}`,
    );
    const r = await activar({ name: "Tienda" });
    expect([r.status, r.cuerpo.code]).toEqual([403, "account_suspended"]);
  });
});
