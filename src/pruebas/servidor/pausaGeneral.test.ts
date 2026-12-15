// @vitest-environment node
// Pausa general («modo vacaciones», punto 5): preferencia `pause`, aprobación bloqueada con 409 `paused`, fin por
// fecha y pausa/reanudación de los servidores multiuso en el MCP (igualación con el estado deseado).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ajustesUsuario, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import {
  hoyEnZona,
  normalizarPreferencias,
  pausaVigente,
  aplicarCambios,
  PREFERENCIAS_POR_DEFECTO,
} from "@/servidor/ajustes/preferencias";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { McpFalso, TOKEN_ADMIN_PRUEBA } from "./mcpFalso";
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
    tokenExternoEmitidoEn: new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10),
  }));
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

async function entrar(): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  expect(
    (await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
  await activarDosFactoresDelTitular(bd);
  return c;
}
const dia = (suma: number) => new Date(Date.now() + suma * 86_400_000).toISOString().slice(0, 10);

describe("preferencia pause", () => {
  it("por defecto apagada; se enciende con o sin fecha y apagarla olvida la fecha", async () => {
    const c = await entrar();
    expect((await c.pedir("GET /me/settings")).cuerpo.preferences.pause).toEqual({
      active: false,
      until: null,
    });
    const hasta = dia(5);
    const on = await c.pedir("PUT /me/settings", {
      preferences: { pause: { active: true, until: hasta } },
    });
    expect([on.status, on.cuerpo.preferences.pause]).toEqual([200, { active: true, until: hasta }]);
    const off = await c.pedir("PUT /me/settings", { preferences: { pause: { active: false } } });
    expect(off.cuerpo.preferences.pause).toEqual({ active: false, until: null });
  });

  it("fecha mal formada o ya pasada: 422 con el campo", async () => {
    const c = await entrar();
    for (const until of ["mañana", "2026-02-31", dia(-3)]) {
      const r = await c.pedir("PUT /me/settings", {
        preferences: { pause: { active: true, until } },
      });
      expect([r.status, r.cuerpo.errors[0].field]).toEqual([422, "preferences.pause.until"]);
    }
  });

  it("pasado el último día se acaba sola (y el último día aún vale)", () => {
    const zona = PREFERENCIAS_POR_DEFECTO.display.time_zone;
    const hoy = hoyEnZona(new Date(), zona);
    const ayer = hoyEnZona(new Date(Date.now() - 86_400_000), zona);
    const base = { pause: { active: true, until: hoy } };
    expect(pausaVigente(normalizarPreferencias(base))).toBe(true);
    expect(normalizarPreferencias({ pause: { active: true, until: ayer } }).pause).toEqual({
      active: false,
      until: null,
    });
    expect(aplicarCambios(PREFERENCIAS_POR_DEFECTO, { pause: { active: true } }).pause).toEqual({
      active: true,
      until: null,
    });
  });
});

describe("efecto de la pausa", () => {
  it("con la pausa activa no se aprueba (409 paused) y la publicación sigue pendiente; al quitarla se puede", async () => {
    const job = mcp.anadir();
    const c = await entrar();
    await c.pedir("PUT /me/settings", { preferences: { pause: { active: true } } });
    const r = await c.pedir(
      "POST /servers/:sid/posts/:id/approve",
      {},
      { params: { sid: idServidor, id: job.id }, version: 1 },
    );
    expect([r.status, r.cuerpo.code]).toEqual([409, "paused"]);
    expect(job.status).toBe("pending_approval");
    await c.pedir("PUT /me/settings", { preferences: { pause: { active: false } } });
    const ok = await c.pedir(
      "POST /servers/:sid/posts/:id/approve",
      {},
      { params: { sid: idServidor, id: job.id }, version: 1 },
    );
    expect(ok.status).toBe(200);
  });

  it("guardar la pausa no falla aunque la persona no tenga servidores multiuso", async () => {
    const c = await entrar();
    const r = await c.pedir("PUT /me/settings", { preferences: { pause: { active: true } } });
    expect(r.status).toBe(200);
    const [f] = await bd
      .select()
      .from(ajustesUsuario)
      .where(eq(ajustesUsuario.userId, (await bd.select().from(user))[0].id));
    expect(normalizarPreferencias(f?.preferencias).pause.active).toBe(true);
  });
});
