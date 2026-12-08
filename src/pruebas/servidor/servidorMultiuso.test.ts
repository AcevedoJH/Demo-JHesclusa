// @vitest-environment node
// Servidores multiuso de una persona (6.2c): un servidor del panel = un perfil del MCP, con nombre obligatorio y
// único por persona (sin distinguir mayúsculas), y sin perfiles huérfanos en el MCP.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { servidoresMcp, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { ErrorHttp } from "@/servidor/http/errores";
import { contextoTokenMcp } from "@/servidor/http/manejadoresCola";
import { comprobarServidor } from "@/servidor/mcp/salud";
import { registrarServicioMcp, SLUG_MULTIUSO } from "@/servidor/mcp/servicioMcp";
import {
  crearServidorMultiuso,
  darDeBajaPerfilMultiuso,
  validarNombreServidor,
} from "@/servidor/mcp/servidorMultiuso";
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
let ana: string;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  ana = (await bd.select().from(user))[0]!.id;
  mcp = new McpMultiusoFalso();
  mcp.perfilesUnicos = true;
  await mcp.iniciar();
  await registrarServicioMcp(bd, srv.boveda, {
    slug: SLUG_MULTIUSO,
    urlAdmin: mcp.url,
    urlMcp: "http://multipurpose-mcp:3000",
    secretoMaestro: MAESTRO_PRUEBA,
  });
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

const crear = (nombre: string, propietario = ana, maximo = 20) =>
  crearServidorMultiuso(srv, { propietario, nombre, categoria: "social" }, maximo);
const fallo = async (p: Promise<unknown>): Promise<ErrorHttp> => {
  try {
    await p;
  } catch (e) {
    return e as ErrorHttp;
  }
  throw new Error("debía fallar");
};
const filas = () => bd.select().from(servidoresMcp);

describe("nombre del servidor", () => {
  it("se limpia (espacios) y se acepta de 1 a 40 caracteres", () => {
    expect(validarNombreServidor("  Tienda online  ")).toBe("Tienda online");
    expect(validarNombreServidor("a")).toBe("a");
    expect(validarNombreServidor("ñ".repeat(40))).toHaveLength(40);
  });
  it.each([
    ["vacío", ""],
    ["solo espacios", "   "],
    ["41 caracteres", "a".repeat(41)],
    ["con salto de línea", "Tienda\nonline"],
    ["con carácter de control", "Tien\u0000da"],
    ["con cambio de dirección del texto", "Tienda ‮txt.exe"],
  ])("rechaza: %s", (_n, nombre) => {
    expect(() => validarNombreServidor(nombre)).toThrow(
      expect.objectContaining({
        status: 422,
        extras: { errors: [{ field: "name", code: "invalid" }] },
      }),
    );
  });
});

describe("alta de un servidor multiuso", () => {
  it("crea el perfil en el MCP y guarda la fila con el token del agente CIFRADO para el gateway", async () => {
    const r = await crear("Tienda online");
    const [fila] = await filas();
    expect(fila).toMatchObject({
      id: r.id,
      propietario: ana,
      nombre: "Tienda online",
      slug: "tienda-online",
      origen: "platform",
      tipo: "multipurpose",
      categoria: "social",
      urlMcp: "http://multipurpose-mcp:3000",
      urlAdmin: null,
      tokenAdminCifrado: null,
      perfilMcp: r.perfilMcp,
    });
    expect(fila?.servicioId).toBeTruthy();
    expect(mcp.perfilesVivos.has(r.perfilMcp)).toBe(true);
    // El token del agente está cifrado y atado a SU fila y a su uso: el gateway lo descifra con ese contexto.
    const token = srv.boveda.descifrar(fila!.tokenMcpCifrado!, contextoTokenMcp(r.id));
    expect(token).toMatch(/^mpm_agente_1_/);
    expect(JSON.stringify(fila)).not.toContain(token);
    expect(() => srv.boveda.descifrar(fila!.tokenMcpCifrado!, "servidor:otro:token_mcp")).toThrow();
  });

  it("varios servidores por persona, cada uno con SU perfil; los slugs que chocan se numeran", async () => {
    const a = await crear("Tienda 1");
    const b = await crear("Tienda-1");
    const c = await crear("Otra cuenta");
    expect(new Set([a.perfilMcp, b.perfilMcp, c.perfilMcp]).size).toBe(3);
    expect([a.slug, b.slug, c.slug]).toEqual(["tienda-1", "tienda-1-2", "otra-cuenta"]);
  });

  it("el nombre es único por persona SIN distinguir mayúsculas (409) y no se crea ningún perfil de más", async () => {
    await crear("Tienda");
    for (const repetido of ["tienda", "TIENDA", " Tienda "]) {
      const e = await fallo(crear(repetido));
      expect([e.status, e.code]).toEqual([409, "already_exists"]);
      expect(e.extras.errors).toEqual([{ field: "name", code: "taken" }]);
    }
    expect(await filas()).toHaveLength(1);
    expect(mcp.perfilesVivos.size).toBe(1);
  });

  it("otra persona sí puede usar el mismo nombre", async () => {
    await crear("Tienda");
    const [{ id: otra }] = await bd
      .insert(user)
      .values({ id: "otra-persona", name: "Otra", email: "otra@ejemplo.es", emailVerified: true })
      .returning({ id: user.id });
    await expect(crear("Tienda", otra)).resolves.toBeTruthy();
  });

  it("dos altas a la vez con el mismo nombre: gana una y el perfil de la perdedora se BORRA del MCP", async () => {
    const resultados = await Promise.allSettled([crear("Carrera"), crear("carrera")]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const perdedora = resultados.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect((perdedora.reason as ErrorHttp).status).toBe(409);
    expect(await filas()).toHaveLength(1);
    expect(mcp.perfilesVivos.size).toBe(1);
  });

  it("al llegar al máximo de servidores de la persona: 409 y NO se crea ningún perfil", async () => {
    await crear("Uno", ana, 1);
    const e = await fallo(crear("Dos", ana, 1));
    expect([e.status, e.code]).toEqual([409, "limit_reached"]);
    expect(mcp.perfilesVivos.size).toBe(1);
  });

  it("sin servicio dado de alta: 503 y nada queda guardado", async () => {
    const limpio = await crearServidorPrueba();
    try {
      const id = (await limpio.bd.select().from(user))[0]!.id;
      const e = await fallo(
        crearServidorMultiuso(
          limpio.srv,
          { propietario: id, nombre: "X", categoria: "social" },
          20,
        ),
      );
      expect([e.status, e.code]).toEqual([503, "service_unavailable"]);
      expect(await limpio.bd.select().from(servidoresMcp)).toHaveLength(0);
    } finally {
      await limpio.cerrar();
    }
  });

  it("el MCP no contesta: 502 genérico y nada queda guardado", async () => {
    await mcp.cerrar();
    const e = await fallo(crear("Tienda"));
    expect([e.status, e.code]).toEqual([502, "upstream_error"]);
    expect(await filas()).toHaveLength(0);
    mcp = new McpMultiusoFalso(); // para que `afterEach` pueda cerrar
    await mcp.iniciar();
  });
});

describe("baja del perfil y salud", () => {
  it("dar de baja borra el perfil en el MCP; si ya no existía (404) se da por hecho", async () => {
    const r = await crear("Tienda");
    const fila = (await filas())[0]!;
    await darDeBajaPerfilMultiuso(srv, fila);
    expect(mcp.perfilesVivos.has(r.perfilMcp)).toBe(false);
    await expect(darDeBajaPerfilMultiuso(srv, fila)).resolves.toBeUndefined();
  });

  it("con otros tipos de servidor no hace nada", async () => {
    const fila = {
      ...(await (async () => (await crear("T"), (await filas())[0]!))()),
      tipo: "approval-queue",
    };
    await darDeBajaPerfilMultiuso(srv, fila);
    expect(mcp.perfilesVivos.size).toBe(1);
  });

  it("si el MCP no contesta, falla (502) para que NO se borre la fila", async () => {
    await crear("Tienda");
    const fila = (await filas())[0]!;
    await mcp.cerrar();
    expect((await fallo(darDeBajaPerfilMultiuso(srv, fila))).status).toBe(502);
    mcp = new McpMultiusoFalso();
    await mcp.iniciar();
  });

  it("la comprobación de salud: en línea si el MCP contesta y el perfil existe; sin conexión si no", async () => {
    const r = await crear("Tienda");
    const fila = (await filas())[0]!;
    expect((await comprobarServidor(srv, fila)).ultimoEstado).toBe("online");
    mcp.perfilesVivos.delete(r.perfilMcp);
    expect((await comprobarServidor(srv, fila)).ultimoEstado).toBe("offline");
  });
});

describe("DELETE /servers/:sid de un servidor multiuso", () => {
  async function entrar(): Promise<ClientePrueba> {
    const c = new ClientePrueba(srv);
    await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
    await activarDosFactoresDelTitular(bd);
    return c;
  }

  it("da de baja su perfil en el MCP y luego borra la fila", async () => {
    const r = await crear("Tienda online");
    const c = await entrar();
    const ok = await c.pedir(
      "DELETE /servers/:sid",
      { confirm_name: "Tienda online" },
      { params: { sid: r.id } },
    );
    expect([ok.status, ok.cuerpo.deleted]).toEqual([200, true]);
    expect(mcp.perfilesVivos.has(r.perfilMcp)).toBe(false);
    expect(await filas()).toHaveLength(0);
  });

  it("si el MCP no contesta: 502 y NO se borra nada (ni la fila ni el perfil)", async () => {
    const r = await crear("Tienda online");
    const c = await entrar();
    await mcp.cerrar();
    const mal = await c.pedir(
      "DELETE /servers/:sid",
      { confirm_name: "Tienda online" },
      { params: { sid: r.id } },
    );
    expect(mal.status).toBe(502);
    expect((await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, r.id))).length).toBe(
      1,
    );
    mcp = new McpMultiusoFalso();
    await mcp.iniciar();
  });
});
