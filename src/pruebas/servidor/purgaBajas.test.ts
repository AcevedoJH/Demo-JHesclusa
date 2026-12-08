// @vitest-environment node
// BE-14 · b2: la purga real de las cuentas que pidieron la baja y ya cumplieron los 14 días.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import {
  auditoria,
  declaracionesEdad,
  medidasCuenta,
  servidoresMcp,
  session,
  user,
} from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { purgarBajasVencidas } from "@/servidor/cuentas/purga";
import { huellaCorreo } from "@/servidor/moderacion/huellaCorreo";
import { registrarServicioMcp, SLUG_MULTIUSO } from "@/servidor/mcp/servicioMcp";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import { ClientePrueba, CLAVE_PRUEBA, crearServidorPrueba, ORIGEN } from "./ayudasHttp";
import { MAESTRO_PRUEBA, McpMultiusoFalso } from "./mcpMultiusoFalso";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let mcp: McpMultiusoFalso;
let ana: string;
const CORREO = "ana@ejemplo.com";
const AYER = new Date(Date.now() - 86_400_000);
const MANANA = new Date(Date.now() + 86_400_000);

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  mcp = new McpMultiusoFalso();
  mcp.perfilesUnicos = true;
  await mcp.iniciar();
  await registrarServicioMcp(bd, srv.boveda, {
    slug: SLUG_MULTIUSO,
    urlAdmin: mcp.url,
    urlMcp: "http://multipurpose-mcp:3000",
    secretoMaestro: MAESTRO_PRUEBA,
  });
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  ana = (
    await abierta.api.signUpEmail({ body: { email: CORREO, password: CLAVE_PRUEBA, name: "Ana" } })
  ).user.id;
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

const existe = async (id = ana) => (await bd.select().from(user).where(eq(user.id, id))).length > 0;
const pedirBaja = (cuando: Date) =>
  bd.update(user).set({ bajaProgramadaEn: cuando }).where(eq(user.id, ana));

describe("purga de bajas vencidas", () => {
  it("borra la cuenta cuyo plazo ya pasó, con sus sesiones, y deja un apunte sin datos personales", async () => {
    await pedirBaja(AYER);
    const r = await purgarBajasVencidas(srv);
    expect(r).toEqual({ purgadas: 1, pendientes: 0, omitidas: 0 });
    expect(await existe()).toBe(false);
    expect(await bd.select().from(session).where(eq(session.userId, ana))).toHaveLength(0);
    const apuntes = (await bd.select().from(auditoria)).filter((a) => a.accion === "cuenta.purgar");
    expect(apuntes).toHaveLength(1);
    expect(JSON.stringify(apuntes)).not.toContain(CORREO);
  });

  it("no toca la cuenta cuyo plazo aún no llegó ni la que no pidió la baja", async () => {
    await pedirBaja(MANANA);
    expect(await purgarBajasVencidas(srv)).toEqual({ purgadas: 0, pendientes: 0, omitidas: 0 });
    expect(await existe()).toBe(true);
    await bd.update(user).set({ bajaProgramadaEn: null }).where(eq(user.id, ana));
    await purgarBajasVencidas(srv);
    expect(await existe()).toBe(true);
  });

  it("conserva lo que se debe conservar (declaración de edad, historial de medidas)", async () => {
    await bd.insert(declaracionesEdad).values({
      cuenta: ana,
      fechaNacimiento: "1990-01-01",
      versionTerminos: "v1",
      versionPrivacidad: "v1",
    });
    // Una reactivación sin penalización previa deja historial pero no bloquea la baja.
    await bd.insert(medidasCuenta).values({
      cuenta: ana,
      huellaCorreo: huellaCorreo(srv.claveSello, CORREO),
      tipo: "reactivate",
      estadoAnterior: "active",
      estadoNuevo: "active",
      actor: "titular",
    });
    await pedirBaja(AYER);
    await purgarBajasVencidas(srv);
    expect(await existe()).toBe(false);
    expect(
      await bd.select().from(declaracionesEdad).where(eq(declaracionesEdad.cuenta, ana)),
    ).toHaveLength(1);
    expect(await bd.select().from(medidasCuenta).where(eq(medidasCuenta.cuenta, ana))).toHaveLength(
      1,
    );
  });

  it("NO borra a quien tiene o tuvo una penalización, aunque el plazo haya vencido", async () => {
    await bd.update(user).set({ avisosN: 1 }).where(eq(user.id, ana));
    await pedirBaja(AYER);
    expect(await purgarBajasVencidas(srv)).toEqual({ purgadas: 0, pendientes: 0, omitidas: 1 });
    expect(await existe()).toBe(true);
    // Y con una suspensión en el historial, también.
    await bd.update(user).set({ avisosN: 0 }).where(eq(user.id, ana));
    await bd.insert(medidasCuenta).values({
      cuenta: ana,
      huellaCorreo: huellaCorreo(srv.claveSello, CORREO),
      tipo: "suspend",
      categoria: "spam",
      estadoAnterior: "active",
      estadoNuevo: "active",
      actor: "titular",
    });
    expect((await purgarBajasVencidas(srv)).omitidas).toBe(1);
    expect(await existe()).toBe(true);
  });

  it("nunca borra al titular, ni siquiera con una fecha puesta a mano", async () => {
    const [t] = await bd.select().from(user).where(eq(user.rol, "owner"));
    await bd.update(user).set({ bajaProgramadaEn: AYER }).where(eq(user.id, t!.id));
    expect((await purgarBajasVencidas(srv)).omitidas).toBe(1);
    expect(await existe(t!.id)).toBe(true);
  });

  it("da de baja sus perfiles del MCP multiuso al purgar", async () => {
    const c = new ClientePrueba(srv);
    await c.pedir("POST /auth/login", { email: CORREO, password: CLAVE_PRUEBA });
    const sid = (
      await c.pedir(
        "POST /catalog/:id/activate",
        { name: "Mi tienda" },
        { params: { id: "multiuso" } },
      )
    ).cuerpo.id as string;
    const [fila] = await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, sid));
    expect(mcp.perfilesVivos.has(fila!.perfilMcp!)).toBe(true);
    await pedirBaja(AYER);
    expect((await purgarBajasVencidas(srv)).purgadas).toBe(1);
    expect(mcp.perfilesVivos.has(fila!.perfilMcp!)).toBe(false);
    expect(await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, sid))).toHaveLength(0);
  });

  it("si el MCP no contesta no se borra nada y se reintenta en la siguiente pasada", async () => {
    const c = new ClientePrueba(srv);
    await c.pedir("POST /auth/login", { email: CORREO, password: CLAVE_PRUEBA });
    await c.pedir(
      "POST /catalog/:id/activate",
      { name: "Mi tienda" },
      { params: { id: "multiuso" } },
    );
    await pedirBaja(AYER);
    await mcp.cerrar();
    const caido = await purgarBajasVencidas(srv);
    expect(caido).toEqual({ purgadas: 0, pendientes: 1, omitidas: 0 });
    expect(await existe()).toBe(true);
    // Vuelve el MCP (en otro puerto, de ahí que se vuelva a registrar su dirección): la siguiente pasada ya puede.
    const perfiles = [...mcp.perfilesVivos];
    mcp = new McpMultiusoFalso();
    mcp.perfilesUnicos = true;
    await mcp.iniciar();
    for (const p of perfiles) mcp.perfilesVivos.add(p);
    await registrarServicioMcp(bd, srv.boveda, {
      slug: SLUG_MULTIUSO,
      urlAdmin: mcp.url,
      urlMcp: "http://multipurpose-mcp:3000",
      secretoMaestro: MAESTRO_PRUEBA,
    });
    expect((await purgarBajasVencidas(srv)).purgadas).toBe(1);
    expect(await existe()).toBe(false);
  });

  it("es idempotente: una segunda pasada no encuentra nada", async () => {
    await pedirBaja(AYER);
    await purgarBajasVencidas(srv);
    expect(await purgarBajasVencidas(srv)).toEqual({ purgadas: 0, pendientes: 0, omitidas: 0 });
  });
});
