// @vitest-environment node
// El servicio MCP multiuso en la base del panel: una sola credencial de servicio, cifrada, atada a su fila (6.2b).
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { serviciosMcp } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import {
  clienteDelServicio,
  contextoSecretoMaestro,
  obtenerServicioMcp,
  registrarServicioMcp,
  SLUG_MULTIUSO,
  type DatosServicioMcp,
} from "@/servidor/mcp/servicioMcp";
import { crearServidorPrueba } from "./ayudasHttp";
import { MAESTRO_PRUEBA, McpMultiusoFalso } from "./mcpMultiusoFalso";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let mcp: McpMultiusoFalso;

const datos = (extra: Partial<DatosServicioMcp> = {}): DatosServicioMcp => ({
  slug: SLUG_MULTIUSO,
  urlAdmin: mcp.url,
  urlMcp: "http://multipurpose-mcp:3000",
  secretoMaestro: MAESTRO_PRUEBA,
  ...extra,
});

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  mcp = new McpMultiusoFalso();
  await mcp.iniciar();
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

describe("servicio MCP multiuso: alta", () => {
  it("guarda el secreto maestro CIFRADO (en la base no aparece en claro) y la fecha de hoy", async () => {
    const ahora = () => Date.parse("2026-12-08T10:00:00Z");
    const r = await registrarServicioMcp(bd, srv.boveda, datos(), ahora);
    expect(r.creado).toBe(true);
    const [fila] = await bd.select().from(serviciosMcp);
    expect(fila?.secretoMaestroCifrado).toBeTruthy();
    expect(JSON.stringify(fila)).not.toContain(MAESTRO_PRUEBA);
    expect(fila?.rotadoEn).toBe("2026-12-08");
    expect(fila?.version).toBe(1);
  });

  it("el cliente del servicio funciona de verdad: el MCP (falso) acepta el token derivado del maestro guardado", async () => {
    await registrarServicioMcp(bd, srv.boveda, datos());
    const fila = await obtenerServicioMcp(bd, SLUG_MULTIUSO);
    expect(fila).not.toBeNull();
    const cliente = clienteDelServicio(srv.boveda, fila!);
    expect((await cliente.estado()).admin_token.max_age_days).toBe(30);
  });

  it("el secreto está atado a SU fila: copiado a otra, no se puede descifrar", async () => {
    const { id } = await registrarServicioMcp(bd, srv.boveda, datos());
    const [fila] = await bd.select().from(serviciosMcp).where(eq(serviciosMcp.id, id));
    expect(() =>
      srv.boveda.descifrar(fila!.secretoMaestroCifrado, contextoSecretoMaestro("otra-fila")),
    ).toThrow();
    // ni haciéndose pasar por el token de un servidor: contexto distinto
    expect(() =>
      srv.boveda.descifrar(fila!.secretoMaestroCifrado, `servidor:${id}:token_admin`),
    ).toThrow();
  });
});

describe("servicio MCP multiuso: rotación del secreto maestro", () => {
  it("repetir el alta con otro secreto lo ACTUALIZA (misma fila, versión +1, fecha nueva); el viejo deja de valer", async () => {
    const t0 = Date.parse("2026-12-01T10:00:00Z");
    const a = await registrarServicioMcp(bd, srv.boveda, datos(), () => t0);
    const t1 = Date.parse("2026-12-30T10:00:00Z");
    const b = await registrarServicioMcp(
      bd,
      srv.boveda,
      datos({ secretoMaestro: "n".repeat(48) }),
      () => t1,
    );
    expect(b).toEqual({ id: a.id, creado: false });
    const filas = await bd.select().from(serviciosMcp);
    expect(filas).toHaveLength(1);
    expect(filas[0]?.version).toBe(2);
    expect(filas[0]?.rotadoEn).toBe("2026-12-30");
    // El cliente ahora usa el maestro NUEVO: el MCP falso solo conoce el viejo → 502 genérico.
    const cliente = clienteDelServicio(srv.boveda, (await obtenerServicioMcp(bd, SLUG_MULTIUSO))!);
    await expect(cliente.estado()).rejects.toMatchObject({ status: 502 });
  });

  it("se puede indicar la fecha de rotación a mano", async () => {
    await registrarServicioMcp(bd, srv.boveda, datos({ rotadoEn: "2026-11-20" }));
    expect((await obtenerServicioMcp(bd, SLUG_MULTIUSO))?.rotadoEn).toBe("2026-11-20");
  });
});

describe("servicio MCP multiuso: validación", () => {
  it.each([
    ["secreto corto", { secretoMaestro: "corto" }],
    ["slug con mayúsculas", { slug: "Multiuso" }],
    ["urlAdmin que no es dirección", { urlAdmin: "esto no es una url" }],
    ["urlAdmin con usuario y contraseña", { urlAdmin: "http://u:p@host:3001" }],
    ["urlMcp con otro protocolo", { urlMcp: "ftp://host" }],
    ["las dos puertas iguales", { urlMcp: "http://x:3001", urlAdmin: "http://x:3001" }],
    ["fecha imposible", { rotadoEn: "2026-02-31" }],
  ] as [string, Partial<DatosServicioMcp>][])("rechaza: %s", async (_n, extra) => {
    await expect(registrarServicioMcp(bd, srv.boveda, datos(extra))).rejects.toThrow();
    expect(await bd.select().from(serviciosMcp)).toHaveLength(0);
  });

  it("un servicio que no existe da null", async () => {
    expect(await obtenerServicioMcp(bd, "no-existe")).toBeNull();
  });
});
