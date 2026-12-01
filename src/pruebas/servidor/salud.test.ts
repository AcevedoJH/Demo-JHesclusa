// @vitest-environment node
// Salud de los servidores MCP (BE-5, paso 5.2): comprobar, guardar, repetir y comprobar a petición.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auditoria, servidoresMcp, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import {
  ESPERA_ENTRE_COMPROBACIONES_MS,
  comprobarServidor,
  comprobarTodos,
  conEstadoAlDia,
  programarPeriodica,
} from "@/servidor/mcp/salud";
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
let idTitular: string;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  mcp = new McpFalso();
  await mcp.iniciar();
  idTitular = (await bd.select().from(user))[0].id;
  ({ id: idServidor } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Instagram RecuperaFit",
    slug: "instagram",
    urlAdmin: mcp.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
  }));
});
afterEach(async () => {
  vi.useRealTimers();
  await mcp.cerrar();
  await cerrarBd();
});

const fila = async () =>
  (await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, idServidor)))[0];
const cambiosDeEstado = async () =>
  (await bd.select().from(auditoria)).filter((f) => f.accion === "servidor.cambio_estado");
const comprobaciones = () =>
  mcp.peticiones.filter((p) => p.ruta.endsWith("/admin/manifest")).length;
const ruta = { params: { sid: "" } };

async function entrar(): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  return c;
}

describe("comprobarServidor", () => {
  it("si responde: lo guarda como «online» con su versión y la del contrato; si no, «offline»", async () => {
    const f1 = await comprobarServidor(srv, await fila());
    expect(f1.ultimoEstado).toBe("online");
    expect(f1.versionServidor).toBeTruthy();
    expect(f1.versionContrato).toBe("1");
    expect((await fila()).ultimaComprobacion).not.toBeNull();
    await mcp.cerrar();
    const f2 = await comprobarServidor(srv, await fila());
    expect(f2.ultimoEstado).toBe("offline");
    expect((await fila()).ultimoEstado).toBe("offline");
    mcp = new McpFalso();
    await mcp.iniciar();
  });

  it("deja en la auditoría SOLO los cambios de estado (no la primera comprobación ni las repeticiones)", async () => {
    await comprobarServidor(srv, await fila()); // primera: no hay estado anterior
    await comprobarServidor(srv, await fila()); // sin cambio
    expect(await cambiosDeEstado()).toHaveLength(0);
    await mcp.cerrar();
    await comprobarServidor(srv, await fila()); // online → offline
    await comprobarServidor(srv, await fila()); // sigue offline
    const cambios = await cambiosDeEstado();
    expect(cambios).toHaveLength(1);
    expect(cambios[0]).toMatchObject({ actor: "sistema", propietario: idTitular });
    expect(cambios[0].detalles).toEqual({ de: "online", a: "offline" });
    mcp = new McpFalso();
    await mcp.iniciar();
  });

  it("un servidor desconectado por la persona no se comprueba nunca (ni por sus propios medios)", async () => {
    await bd.update(servidoresMcp).set({ conectado: false });
    const f = await comprobarServidor(srv, await fila());
    expect(f.ultimoEstado).toBeNull();
    expect(comprobaciones()).toBe(0);
  });

  it("conEstadoAlDia solo pregunta si lo guardado es viejo", async () => {
    const ahora = Date.now();
    await conEstadoAlDia(srv, await fila(), ahora);
    await conEstadoAlDia(srv, await fila(), ahora + 60_000);
    expect(comprobaciones()).toBe(1);
    await conEstadoAlDia(srv, await fila(), ahora + 6 * 60_000);
    expect(comprobaciones()).toBe(2);
  });
});

describe("comprobarTodos", () => {
  it("comprueba los servidores conectados de todas las personas y se salta los desconectados", async () => {
    await bd
      .insert(user)
      .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
    const { id: ajeno } = await registrarServidorCola(bd, srv.boveda, {
      propietario: "otra",
      nombre: "Ajeno",
      slug: "ajeno",
      urlAdmin: mcp.url,
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    });
    const { id: apagado } = await registrarServidorCola(bd, srv.boveda, {
      propietario: idTitular,
      nombre: "Apagado",
      slug: "apagado",
      urlAdmin: mcp.url,
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    });
    await bd.update(servidoresMcp).set({ conectado: false }).where(eq(servidoresMcp.id, apagado));
    expect(await comprobarTodos(srv)).toBe(2);
    const todos = await bd.select().from(servidoresMcp);
    const por = (id: string) => todos.find((f) => f.id === id)!;
    expect(por(idServidor).ultimoEstado).toBe("online");
    expect(por(ajeno).ultimoEstado).toBe("online");
    expect(por(apagado).ultimoEstado).toBeNull();
  });

  it("un servidor que falla no impide comprobar los demás", async () => {
    const { id: roto } = await registrarServidorCola(bd, srv.boveda, {
      propietario: idTitular,
      nombre: "Roto",
      slug: "roto",
      urlAdmin: "http://127.0.0.1:1",
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    });
    expect(await comprobarTodos(srv)).toBe(2);
    const todos = await bd.select().from(servidoresMcp);
    expect(todos.find((f) => f.id === roto)?.ultimoEstado).toBe("offline");
    expect(todos.find((f) => f.id === idServidor)?.ultimoEstado).toBe("online");
  });
});

describe("programarPeriodica", () => {
  it("la primera vez a los X segundos y luego cada Y; no se solapa y se puede detener", async () => {
    vi.useFakeTimers();
    let activas = 0;
    let maxActivas = 0;
    const tarea = vi.fn(async () => {
      activas += 1;
      maxActivas = Math.max(maxActivas, activas);
      await new Promise((r) => setTimeout(r, 40_000)); // tarda más que el intervalo
      activas -= 1;
    });
    const detener = programarPeriodica(tarea, 10_000, 5_000);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(tarea).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(tarea).toHaveBeenCalledTimes(1); // la primera
    await vi.advanceTimersByTimeAsync(30_000); // el intervalo salta varias veces mientras la tarea sigue
    expect(tarea).toHaveBeenCalledTimes(1);
    expect(maxActivas).toBe(1); // nunca dos a la vez
    await vi.advanceTimersByTimeAsync(20_000); // la tarea ya terminó: el siguiente tic la vuelve a lanzar
    expect(tarea.mock.calls.length).toBeGreaterThanOrEqual(2);
    detener();
    const llamadas = tarea.mock.calls.length;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(tarea).toHaveBeenCalledTimes(llamadas);
  });

  it("una tarea que falla no detiene las siguientes", async () => {
    vi.useFakeTimers();
    const silencio = vi.spyOn(console, "error").mockImplementation(() => {});
    const tarea = vi.fn(async () => {
      throw new Error("detalle interno");
    });
    const detener = programarPeriodica(tarea, 1_000, 1_000);
    await vi.advanceTimersByTimeAsync(3_500);
    expect(tarea.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(silencio.mock.calls.join(" ")).not.toContain("detalle interno");
    detener();
    silencio.mockRestore();
  });
});

describe("POST /servers/:sid/health-check", () => {
  it("comprueba ahora (sin esperar los 5 min), devuelve el estado nuevo y actualiza la base de datos", async () => {
    const c = await entrar();
    await comprobarServidor(srv, await fila()); // estado reciente: «online»
    await mcp.cerrar();
    // Una comprobación reciente (< 5 s) devuelve lo guardado; pasado ese margen, comprueba de verdad.
    await bd.update(servidoresMcp).set({
      ultimaComprobacion: new Date(Date.now() - ESPERA_ENTRE_COMPROBACIONES_MS - 1_000),
    });
    const r = await c.pedir("POST /servers/:sid/health-check", {}, { params: { sid: idServidor } });
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ id: idServidor, status: "offline", connected: true });
    expect((await fila()).ultimoEstado).toBe("offline");
    mcp = new McpFalso();
    await mcp.iniciar();
  });

  it("no machaca al servidor: dos peticiones seguidas hacen una sola comprobación", async () => {
    const c = await entrar();
    const p = { params: { sid: idServidor } };
    await c.pedir("POST /servers/:sid/health-check", {}, p);
    await c.pedir("POST /servers/:sid/health-check", {}, p);
    await c.pedir("POST /servers/:sid/health-check", {}, p);
    expect(comprobaciones()).toBe(1);
  });

  it("un servidor desconectado da 409 server_disconnected y no se comprueba", async () => {
    const c = await entrar();
    await bd.update(servidoresMcp).set({ conectado: false });
    const r = await c.pedir("POST /servers/:sid/health-check", {}, { params: { sid: idServidor } });
    expect([r.status, r.cuerpo.code]).toEqual([409, "server_disconnected"]);
    expect(comprobaciones()).toBe(0);
  });

  it("el de otra persona o un id raro dan 404; sin sesión 401; sin CSRF 403; sin 2FA 403", async () => {
    await bd
      .insert(user)
      .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
    const { id: ajeno } = await registrarServidorCola(bd, srv.boveda, {
      propietario: "otra",
      nombre: "Ajeno",
      slug: "ajeno",
      urlAdmin: mcp.url,
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    });
    const anonimo = await new ClientePrueba(srv).pedir(
      "POST /servers/:sid/health-check",
      {},
      { params: { sid: idServidor }, sinCsrf: true },
    );
    expect(anonimo.status).toBeGreaterThanOrEqual(401);
    const sin2fa = new ClientePrueba(srv);
    await sin2fa.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
    const r2 = await sin2fa.pedir(
      "POST /servers/:sid/health-check",
      {},
      { params: { sid: idServidor } },
    );
    expect([r2.status, r2.cuerpo.code]).toEqual([403, "two_factor_missing"]);
    await activarDosFactoresDelTitular(bd);
    for (const sid of [ajeno, "no-es-un-id"]) {
      const r = await sin2fa.pedir("POST /servers/:sid/health-check", {}, { params: { sid } });
      expect([r.status, r.cuerpo.code], sid).toEqual([404, "not_found"]);
    }
    const sinCsrf = await sin2fa.pedir(
      "POST /servers/:sid/health-check",
      {},
      { params: { sid: idServidor }, sinCsrf: true },
    );
    expect(sinCsrf.status).toBe(403);
    void ruta;
  });
});
