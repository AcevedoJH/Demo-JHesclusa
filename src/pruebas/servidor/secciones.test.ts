// @vitest-environment node
// Secciones del menú por categoría (BE-8, ADR-029/030): solo con servidores conectados y con sus contadores.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { servidoresMcp, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { McpFalso, TOKEN_ADMIN_PRUEBA } from "./mcpFalso";
import { ClientePrueba, CLAVE_PRUEBA, CORREO_TITULAR, crearServidorPrueba } from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let mcp1: McpFalso;
let mcp2: McpFalso;
let idTitular: string;
let id1: string;
let id2: string;

async function alta(mcp: McpFalso, nombre: string, slug: string): Promise<string> {
  return (
    await registrarServidorCola(bd, srv.boveda, {
      propietario: idTitular,
      nombre,
      slug,
      urlAdmin: mcp.url,
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    })
  ).id;
}

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  mcp1 = new McpFalso();
  mcp2 = new McpFalso();
  await mcp1.iniciar();
  await mcp2.iniciar();
  idTitular = (await bd.select().from(user))[0].id;
  id1 = await alta(mcp1, "Instagram A", "instagram-a");
  id2 = await alta(mcp2, "Instagram B", "instagram-b");
});
afterEach(async () => {
  await mcp1.cerrar();
  await mcp2.cerrar();
  await cerrarBd();
});

async function entrar(): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  expect(
    (await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
  return c;
}
const poner = (id: string, cambios: Partial<typeof servidoresMcp.$inferInsert>) =>
  bd.update(servidoresMcp).set(cambios).where(eq(servidoresMcp.id, id));

describe("down_since (desde cuándo está caído)", () => {
  it("un servidor que no responde lo lleva (en las secciones y en su ficha) y uno que responde, a null", async () => {
    const c = await entrar();
    const antes = Date.now();
    await mcp1.cerrar(); // deja de responder: la comprobación de salud lo marca «sin conexión» y anota desde cuándo
    const secc = await c.pedir("GET /sections");
    const servidores = secc.cuerpo.items[0].servers as {
      id: string;
      status: string;
      down_since: string | null;
    }[];
    const caido = servidores.find((x) => x.id === id1)!;
    expect(caido.status).toBe("offline");
    expect(Date.parse(caido.down_since!)).toBeGreaterThanOrEqual(antes - 1000);
    expect(servidores.find((x) => x.id === id2)!.down_since).toBeNull();
    const ficha = await c.pedir("GET /servers/:sid", undefined, { params: { sid: id1 } });
    expect(ficha.cuerpo.down_since).toBe(caido.down_since);
    expect(
      (await c.pedir("GET /servers/:sid", undefined, { params: { sid: id2 } })).cuerpo.down_since,
    ).toBeNull();
  });
});

describe("GET /sections", () => {
  it("exige sesión", async () => {
    const r = await new ClientePrueba(srv).pedir("GET /sections");
    expect(r.status).toBe(401);
  });

  it("agrupa por categoría, con el selector de servidores y los contadores de cada uno y de la suma", async () => {
    mcp1.anadir();
    mcp1.anadir();
    mcp2.anadir();
    const c = await entrar();
    const r = await c.pedir("GET /sections");
    expect(r.status).toBe(200);
    expect(r.cuerpo.items).toHaveLength(1);
    const social = r.cuerpo.items[0];
    expect(social).toMatchObject({ category: "social", pending_approval: 3 });
    expect(social.servers.map((s: { name: string }) => s.name)).toEqual([
      "Instagram A",
      "Instagram B",
    ]);
    expect(social.servers.map((s: { pending_approval: number }) => s.pending_approval)).toEqual([
      2, 1,
    ]);
    // Nunca direcciones internas ni tokens.
    expect(JSON.stringify(r.cuerpo)).not.toContain(mcp1.url);
    expect(JSON.stringify(r.cuerpo)).not.toContain(TOKEN_ADMIN_PRUEBA);
  });

  it("un servidor desconectado no cuenta: si es el único de su categoría, la sección desaparece", async () => {
    const c = await entrar();
    await poner(id1, { conectado: false });
    let r = await c.pedir("GET /sections");
    expect(r.cuerpo.items[0].servers.map((s: { id: string }) => s.id)).toEqual([id2]);
    await poner(id2, { conectado: false });
    r = await c.pedir("GET /sections");
    expect(r.cuerpo.items).toEqual([]);
  });

  it("un servidor de otra categoría tiene su propia sección, en el orden fijo de las categorías, y sin contador si no tiene cola", async () => {
    const c = await entrar();
    await poner(id2, { categoria: "correo", tipo: "generic" });
    const r = await c.pedir("GET /sections");
    expect(r.cuerpo.items.map((s: { category: string }) => s.category)).toEqual([
      "social",
      "correo",
    ]);
    expect(r.cuerpo.items[1]).toMatchObject({ pending_approval: null });
    expect(r.cuerpo.items[1].servers[0]).toMatchObject({ id: id2, pending_approval: null });
  });

  it("si un servidor no responde, sale como «sin conexión» y su contador queda en null sin romper lo demás", async () => {
    mcp1.anadir();
    const c = await entrar();
    await poner(id2, { ultimoEstado: "offline", ultimaComprobacion: new Date() });
    const r = await c.pedir("GET /sections");
    const [a, b] = r.cuerpo.items[0].servers;
    expect(a).toMatchObject({ id: id1, status: "online", pending_approval: 1 });
    expect(b).toMatchObject({ id: id2, status: "offline", pending_approval: null });
    expect(r.cuerpo.items[0].pending_approval).toBe(1);
  });

  it("solo ve los servidores de la persona (aislamiento)", async () => {
    const c = await entrar();
    await bd.insert(user).values({
      id: "otra-persona",
      name: "Otra",
      email: "otra@ejemplo.org",
      emailVerified: true,
    } as typeof user.$inferInsert);
    await poner(id2, { propietario: "otra-persona" });
    const r = await c.pedir("GET /sections");
    expect(r.cuerpo.items[0].servers.map((s: { id: string }) => s.id)).toEqual([id1]);
  });
});
