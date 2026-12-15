// @vitest-environment node
// Buzón de avisos (BE-9 v2, ADR-032): condiciones, sincronización sin duplicados, visto, descartar y aislamiento.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq, isNull } from "drizzle-orm";
import { activarAlertaToken } from "@/servidor/ajustes/preferencias";
import { avisos, serviciosMcp, servidoresMcp, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { sincronizarSuscritos } from "@/servidor/avisos/emisor";
import { AnalizadorSse } from "@/servidor/mcp/sse";
import {
  condicionesDe,
  leerCondiciones,
  olvidarEstadoMcp,
  type ServidorParaAvisos,
} from "@/servidor/avisos/servicio";
import type { EstadoMcp } from "@/servidor/mcp/clienteMultiuso";
import { registrarServicioMcp, SLUG_MULTIUSO } from "@/servidor/mcp/servicioMcp";
import { MAESTRO_PRUEBA, McpMultiusoFalso } from "./mcpMultiusoFalso";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { McpFalso, TOKEN_ADMIN_PRUEBA } from "./mcpFalso";
import {
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  activarDosFactoresDelTitular,
} from "./ayudasHttp";

/* ---- Parte 1: las condiciones (función pura, sin base de datos) ---- */

const AHORA = Date.parse("2026-12-04T12:00:00Z");
const diasAtras = (n: number) => new Date(AHORA - n * 86_400_000).toISOString().slice(0, 10);
const srvBase: ServidorParaAvisos = {
  id: "s1",
  nombre: "Instagram",
  tipo: "approval-queue",
  conectado: true,
  desactivadoPorTitular: false,
  ultimoEstado: "online",
  tokenExternoEmitidoEn: diasAtras(10),
  tokenAvisoDias: 14,
};
const conAlertas: { muted_types: never[]; token_alerts: { instagram: boolean; gateway: boolean } } =
  {
    muted_types: [],
    token_alerts: { instagram: true, gateway: false },
  };
const claves = (c: ReturnType<typeof condicionesDe>) => c.map((x) => x.clave);

describe("condiciones de los avisos (lógica pura)", () => {
  it("token de Instagram: solo avisa si la preferencia está activa y el servidor tiene antelación propia", () => {
    const alertas = { instagram: true, gateway: false };
    const prefs = { muted_types: [], token_alerts: alertas };
    const entrada = (emitido: number, aviso: number | null, vigencia?: number) => ({
      dosFactores: true,
      ahora: AHORA,
      servidores: [
        {
          ...srvBase,
          tokenExternoEmitidoEn: diasAtras(emitido),
          tokenAvisoDias: aviso,
          tokenVigenciaDias: vigencia,
        },
      ],
      preferencias: prefs,
    });
    // Quedan ~5 días: con 7 de antelación avisa; con 3 no.
    expect(claves(condicionesDe(entrada(55, 7)))).toEqual(["token_caducidad"]);
    expect(claves(condicionesDe(entrada(55, 3)))).toEqual([]);
    // Sin antelación configurada en el servidor: nada.
    expect(claves(condicionesDe(entrada(58, null)))).toEqual([]);
    // Preferencia apagada (defecto): nada, aunque el servidor tenga aviso.
    expect(
      claves(
        condicionesDe({
          ...entrada(58, 7),
          preferencias: { muted_types: [], token_alerts: { instagram: false, gateway: false } },
        }),
      ),
    ).toEqual([]);
    // Vigencia propia (90 días): 85 días transcurridos → quedan 5.
    expect(claves(condicionesDe(entrada(85, 7, 90)))).toEqual(["token_caducidad"]);
    expect(claves(condicionesDe(entrada(55, 7, 90)))).toEqual([]);
  });

  it("token de gateway: avisa antes de caducar (crítico ≤ 3 días) solo con la preferencia activa", () => {
    const tok = (dias: number, aviso: number | null, revocado = false) => ({
      dosFactores: true,
      ahora: AHORA,
      servidores: [],
      preferencias: { muted_types: [], token_alerts: { instagram: false, gateway: true } },
      tokensGateway: [
        {
          id: "t1",
          nombre: "Claude",
          revocado,
          expiraEn: AHORA + dias * 86_400_000,
          avisoDias: aviso,
        },
      ],
    });
    expect(claves(condicionesDe(tok(10, 7)))).toEqual([]);
    const c = condicionesDe(tok(5, 7));
    expect(claves(c)).toEqual(["gateway_token:t1"]);
    expect(c[0]?.severidad).toBe("warn");
    expect(condicionesDe(tok(2, 7))[0]?.severidad).toBe("critical");
    expect(claves(condicionesDe(tok(2, null)))).toEqual([]);
    expect(claves(condicionesDe(tok(2, 7, true)))).toEqual([]);
    expect(
      claves(
        condicionesDe({
          ...tok(2, 7),
          preferencias: { muted_types: [], token_alerts: { instagram: false, gateway: false } },
        }),
      ),
    ).toEqual([]);
  });

  it("preferencias: un tipo silenciado no sale… salvo si es CRÍTICO", () => {
    const silenciar = (tipos: string[]) => ({
      muted_types: tipos as never,
      token_alerts: { instagram: true, gateway: false },
    });
    // 2FA sin activar (warn): silenciado → no sale.
    const sin2fa = { dosFactores: false, servidores: [], ahora: AHORA };
    expect(claves(condicionesDe(sin2fa))).toEqual(["dos_factores"]);
    expect(
      claves(condicionesDe({ ...sin2fa, preferencias: silenciar(["two_factor_missing"]) })),
    ).toEqual([]);
    // Token a punto de caducar: en warn se puede silenciar; en crítico (≤ 3 días) se ve siempre.
    const tok = (dias: number) => ({
      dosFactores: true,
      ahora: AHORA,
      servidores: [{ ...srvBase, tokenExternoEmitidoEn: diasAtras(60 - dias), tokenAvisoDias: 14 }],
      preferencias: silenciar(["instagram_token_expiring"]),
    });
    expect(claves(condicionesDe(tok(10)))).toEqual([]);
    expect(claves(condicionesDe(tok(2)))).toEqual(["token_caducidad"]);
  });

  it("con 2FA, token lejos de caducar y servidor en línea no hay avisos", () => {
    expect(condicionesDe({ dosFactores: true, servidores: [srvBase], ahora: AHORA })).toEqual([]);
  });

  it("cuentas inactivas sin aviso entregado: aviso de advertencia solo si hay alguna", () => {
    const base = { dosFactores: true, servidores: [], ahora: AHORA };
    expect(claves(condicionesDe({ ...base, inactivasSinAviso: 0 }))).toEqual([]);
    const c = condicionesDe({ ...base, inactivasSinAviso: 2 });
    expect(c).toEqual([
      {
        clave: "inactividad_sin_aviso",
        tipo: "inactivity_unnotified",
        severidad: "warn",
        datos: { count: 2 },
      },
    ]);
  });

  it("sin 2FA hay un aviso de advertencia", () => {
    const c = condicionesDe({ dosFactores: false, servidores: [], ahora: AHORA });
    expect(c).toEqual([
      { clave: "dos_factores", tipo: "two_factor_missing", severidad: "warn", datos: {} },
    ]);
  });

  it("token: a ≤14 días avisa (warn), a ≤3 es crítico, caducado es crítico con 0 días", () => {
    const con = (dias: number) =>
      condicionesDe({
        dosFactores: true,
        servidores: [{ ...srvBase, tokenExternoEmitidoEn: diasAtras(60 - dias) }],
        preferencias: conAlertas,
        ahora: AHORA,
      });
    expect(con(14)[0]).toMatchObject({
      clave: "token_caducidad",
      severidad: "warn",
      datos: { days: 14 },
    });
    expect(con(15)).toEqual([]);
    expect(con(3)[0]?.severidad).toBe("critical");
    expect(con(0)[0]).toMatchObject({ severidad: "critical", datos: { days: 0 } });
  });

  it("token sin fecha anotada avisa de que no se puede avisar de la caducidad", () => {
    const c = condicionesDe({
      dosFactores: true,
      servidores: [{ ...srvBase, tokenExternoEmitidoEn: null }],
      preferencias: conAlertas,
      ahora: AHORA,
    });
    expect(claves(c)).toEqual(["token_sin_fecha"]);
  });

  it("con varios servidores avisa del token más próximo a caducar", () => {
    const c = condicionesDe({
      dosFactores: true,
      servidores: [
        { ...srvBase, id: "a", tokenExternoEmitidoEn: diasAtras(55) },
        { ...srvBase, id: "b", tokenExternoEmitidoEn: diasAtras(20) },
      ],
      preferencias: conAlertas,
      ahora: AHORA,
    });
    expect(c[0]?.datos).toEqual({ days: 5 });
  });

  it("un servidor sin conexión avisa; uno desconectado o desactivado no; los genéricos no dan avisos de token", () => {
    const c = condicionesDe({
      dosFactores: true,
      servidores: [
        { ...srvBase, id: "caido", ultimoEstado: "offline" },
        { ...srvBase, id: "off", ultimoEstado: "offline", conectado: false },
        { ...srvBase, id: "desact", ultimoEstado: "offline", desactivadoPorTitular: true },
        { ...srvBase, id: "gen", tipo: "generic", tokenExternoEmitidoEn: null },
      ],
      ahora: AHORA,
    });
    expect(claves(c)).toEqual(["servidor_offline:caido"]);
    expect(c[0]?.datos).toEqual({ server_id: "caido", server_name: "Instagram" }); // sin hora conocida: sin `since`
  });
});

/* ---- Parte 2: la API con base de datos real (PGlite) ---- */

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let mcp: McpFalso;
let idTitular: string;
let idServidor: string;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  mcp = new McpFalso();
  await mcp.iniciar();
  idTitular = (await bd.select().from(user))[0].id;
  idServidor = (
    await registrarServidorCola(bd, srv.boveda, {
      propietario: idTitular,
      nombre: "Instagram A",
      slug: "instagram-a",
      urlAdmin: mcp.url,
      tokenAdmin: TOKEN_ADMIN_PRUEBA,
    })
  ).id;
  // Punto de partida limpio: el token lejos de caducar y el servidor «en línea y comprobado ahora». El 2FA se
  // activa DESPUÉS de iniciar sesión (con 2FA el acceso pide un código): ver `entrarLimpio`.
  await bd
    .update(servidoresMcp)
    .set({
      tokenExternoEmitidoEn: new Date(Date.now() - 5 * 86_400_000).toISOString().slice(0, 10),
      tokenExternoAvisoDias: 14,
      ultimoEstado: "online",
      ultimaComprobacion: new Date(),
    })
    .where(eq(servidoresMcp.id, idServidor));
  // La preferencia de avisar del token está apagada por defecto: estas pruebas la necesitan encendida.
  await activarAlertaToken(bd, idTitular, "instagram");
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
  return c;
}
/** Inicia sesión y, ya dentro, activa el 2FA: así no hay avisos de partida. */
async function entrarLimpio(): Promise<ClientePrueba> {
  const c = await entrar();
  await bd.update(user).set({ twoFactorEnabled: true });
  await activarDosFactoresDelTitular(bd);
  return c;
}
const sin2fa = () => bd.update(user).set({ twoFactorEnabled: false });
const filasActivas = () =>
  bd
    .select()
    .from(avisos)
    .where(and(eq(avisos.propietario, idTitular), isNull(avisos.resueltoEn)));

describe("GET /notices", () => {
  it("exige sesión", async () => {
    expect((await new ClientePrueba(srv).pedir("GET /notices")).status).toBe(401);
  });

  it("sin condiciones, la lista está vacía", async () => {
    const r = await (await entrarLimpio()).pedir("GET /notices");
    expect(r.status).toBe(200);
    expect(r.cuerpo).toEqual({ items: [], unseen: 0 });
  });

  it("crea el aviso al detectar la condición y NO lo duplica por pedir varias veces", async () => {
    await sin2fa();
    const c = await entrar();
    const a = await c.pedir("GET /notices");
    expect(a.cuerpo.items).toHaveLength(1);
    expect(a.cuerpo.items[0]).toMatchObject({
      key: "dos_factores",
      type: "two_factor_missing",
      severity: "warn",
      seen: false,
    });
    expect(a.cuerpo.unseen).toBe(1);
    await c.pedir("GET /notices");
    await c.pedir("GET /notices");
    expect(await filasActivas()).toHaveLength(1);
  });

  it("no manda datos internos (ni propietario) y los datos solo llevan lo necesario", async () => {
    const c = await entrarLimpio();
    const desde = new Date(Date.now() - 12 * 60_000);
    await bd
      .update(servidoresMcp)
      .set({ ultimoEstado: "offline", ultimaComprobacion: new Date(), caidoDesde: desde });
    const r = await c.pedir("GET /notices");
    const aviso = r.cuerpo.items[0];
    expect(aviso).toMatchObject({
      type: "server_offline",
      data: { server_name: "Instagram A", since: desde.toISOString() },
    });
    expect(Object.keys(aviso).sort()).toEqual(
      ["created_at", "data", "id", "key", "seen", "severity", "type"].sort(),
    );
  });

  it("se resuelve solo al dejar de cumplirse y, si vuelve, nace uno NUEVO sin ver", async () => {
    await sin2fa();
    const c = await entrar();
    await c.pedir("GET /notices");
    await c.pedir("POST /notices/seen");
    await bd.update(user).set({ twoFactorEnabled: true });
    await activarDosFactoresDelTitular(bd);
    expect((await c.pedir("GET /notices")).cuerpo.items).toEqual([]);
    const resueltos = await bd.select().from(avisos).where(eq(avisos.clave, "dos_factores"));
    expect(resueltos).toHaveLength(1);
    expect(resueltos[0]?.resueltoEn).not.toBeNull();
    // Vuelve la condición.
    await sin2fa();
    const otra = await c.pedir("GET /notices");
    expect(otra.cuerpo.items).toHaveLength(1);
    expect(otra.cuerpo.unseen).toBe(1);
    expect(await bd.select().from(avisos).where(eq(avisos.clave, "dos_factores"))).toHaveLength(2);
  });

  it("token: la gravedad sube con los días y, si empeora, vuelve a contar como sin ver", async () => {
    const emitido = (diasQueQuedan: number) =>
      new Date(Date.now() - (60 - diasQueQuedan) * 86_400_000).toISOString().slice(0, 10);
    const c = await entrarLimpio();
    await bd.update(servidoresMcp).set({ tokenExternoEmitidoEn: emitido(9) });
    const a = await c.pedir("GET /notices");
    expect(a.cuerpo.items[0]).toMatchObject({
      key: "token_caducidad",
      severity: "warn",
      data: { days: 9 },
    });
    await c.pedir("POST /notices/seen");
    expect((await c.pedir("GET /notices")).cuerpo.unseen).toBe(0);
    await bd.update(servidoresMcp).set({ tokenExternoEmitidoEn: emitido(2) });
    const b = await c.pedir("GET /notices");
    expect(b.cuerpo.items[0]).toMatchObject({
      severity: "critical",
      data: { days: 2 },
      seen: false,
    });
    expect(b.cuerpo.unseen).toBe(1);
    expect(await filasActivas()).toHaveLength(1);
  });

  it("lo más grave va primero", async () => {
    await sin2fa();
    await bd.update(servidoresMcp).set({
      tokenExternoEmitidoEn: new Date(Date.now() - 59 * 86_400_000).toISOString().slice(0, 10),
    });
    const r = await (await entrar()).pedir("GET /notices");
    expect(r.cuerpo.items.map((i: { severity: string }) => i.severity)).toEqual([
      "critical",
      "warn",
    ]);
  });
});

describe("POST /notices/seen", () => {
  it("exige sesión y marca como vistos los avisos visibles", async () => {
    await sin2fa();
    expect((await new ClientePrueba(srv).pedir("POST /notices/seen")).status).toBe(401);
    const c = await entrar();
    await c.pedir("GET /notices");
    expect((await c.pedir("POST /notices/seen")).cuerpo).toEqual({ marked: 1 });
    expect((await c.pedir("POST /notices/seen")).cuerpo).toEqual({ marked: 0 });
    const r = await c.pedir("GET /notices");
    expect(r.cuerpo).toMatchObject({ unseen: 0 });
    expect(r.cuerpo.items[0].seen).toBe(true);
  });

  it("rechaza la petición sin token CSRF", async () => {
    const c = await entrar();
    expect((await c.pedir("POST /notices/seen", undefined, { sinCsrf: true })).status).toBe(403);
  });
});

describe("POST /notices/:id/dismiss", () => {
  it("descarta el aviso y no vuelve mientras la condición siga activa", async () => {
    await sin2fa();
    const c = await entrar();
    const id = (await c.pedir("GET /notices")).cuerpo.items[0].id as string;
    const r = await c.pedir("POST /notices/:id/dismiss", undefined, { params: { id } });
    expect(r.status).toBe(200);
    expect((await c.pedir("GET /notices")).cuerpo).toEqual({ items: [], unseen: 0 });
    expect(await filasActivas()).toHaveLength(1); // sigue activo (descartado), no se duplica
  });

  it("un id que no existe, mal formado o de otra persona da 404", async () => {
    await sin2fa();
    const c = await entrar();
    const mal = await c.pedir("POST /notices/:id/dismiss", undefined, {
      params: { id: "no-es-un-id" },
    });
    expect(mal.status).toBe(404);
    const ninguno = await c.pedir("POST /notices/:id/dismiss", undefined, {
      params: { id: "00000000-0000-4000-8000-000000000000" },
    });
    expect(ninguno.status).toBe(404);
    await bd.insert(user).values({
      id: "otra-persona",
      name: "Otra",
      email: "otra@ejemplo.org",
      emailVerified: true,
    } as typeof user.$inferInsert);
    const [ajeno] = await bd
      .insert(avisos)
      .values({
        propietario: "otra-persona",
        clave: "dos_factores",
        tipo: "two_factor_missing",
        severidad: "warn",
      })
      .returning();
    const r = await c.pedir("POST /notices/:id/dismiss", undefined, { params: { id: ajeno!.id } });
    expect(r.status).toBe(404);
  });

  it("los avisos de una persona no aparecen en la lista de otra", async () => {
    await sin2fa();
    await bd.insert(user).values({
      id: "otra-persona",
      name: "Otra",
      email: "otra@ejemplo.org",
      emailVerified: true,
    } as typeof user.$inferInsert);
    await bd.insert(avisos).values({
      propietario: "otra-persona",
      clave: "token_sin_fecha",
      tipo: "instagram_token_no_date",
      severidad: "warn",
    });
    const r = await (await entrar()).pedir("GET /notices");
    expect(r.cuerpo.items.map((i: { key: string }) => i.key)).toEqual(["dos_factores"]);
  });
});

/* ---- Parte 3: tiempo real por la conexión de eventos (SSE) ---- */

/**
 * Lector de eventos SSE que lee SIEMPRE en segundo plano y guarda lo que llega en una cola. (Esperar con un tiempo
 * límite encima de `reader.read()` perdería datos: una lectura abandonada se «come» el siguiente trozo.)
 */
class EventosEscuchados {
  private cola: { nombre: string; datos: string }[] = [];
  constructor(lector: ReadableStreamDefaultReader<Uint8Array>) {
    const analizador = new AnalizadorSse();
    const dec = new TextDecoder();
    void (async () => {
      try {
        for (;;) {
          const { value, done } = await lector.read();
          if (done) return;
          this.cola.push(...analizador.empujar(dec.decode(value)));
        }
      } catch {
        /* la conexión se cortó: se acabó */
      }
    })();
  }
  /** Espera un evento con ese nombre (lo saca de la cola) o devuelve `null` si no llega a tiempo. */
  async esperar(nombre: string, ms = 3000) {
    const limite = Date.now() + ms;
    while (Date.now() < limite) {
      const i = this.cola.findIndex((e) => e.nombre === nombre);
      if (i >= 0) return this.cola.splice(i, 1)[0]!;
      await new Promise((r) => setTimeout(r, 20));
    }
    return null;
  }
}

describe("avisos en tiempo real (SSE)", () => {
  it("la tarea periódica emite «creado» al aparecer la condición y «resuelto» al desaparecer, solo a su persona", async () => {
    const c = await entrarLimpio();
    const corte = new AbortController();
    const r = await c.pedir("GET /events", undefined, { crudo: true, señal: corte.signal });
    const eventos = new EventosEscuchados(r.respuesta!.body!.getReader());

    await sin2fa();
    expect(await sincronizarSuscritos(srv)).toBe(1);
    const creado = await eventos.esperar("notice.created");
    expect(creado).not.toBeNull();
    const aviso = JSON.parse(creado!.datos).notice;
    expect(aviso).toMatchObject({
      key: "dos_factores",
      type: "two_factor_missing",
      severity: "warn",
    });
    expect(aviso).not.toHaveProperty("propietario");

    // Una segunda revisión sin cambios no repite nada.
    await sincronizarSuscritos(srv);
    expect(await eventos.esperar("notice.created", 600)).toBeNull();

    await bd.update(user).set({ twoFactorEnabled: true });
    await activarDosFactoresDelTitular(bd);
    await sincronizarSuscritos(srv);
    const resuelto = await eventos.esperar("notice.resolved");
    expect(JSON.parse(resuelto!.datos)).toEqual({ id: aviso.id, key: "dos_factores" });
    corte.abort();
  });

  it("un cambio de gravedad se emite como «actualizado»", async () => {
    const c = await entrarLimpio();
    const corte = new AbortController();
    const r = await c.pedir("GET /events", undefined, { crudo: true, señal: corte.signal });
    const eventos = new EventosEscuchados(r.respuesta!.body!.getReader());
    const emitido = (d: number) =>
      new Date(Date.now() - (60 - d) * 86_400_000).toISOString().slice(0, 10);
    await bd.update(servidoresMcp).set({ tokenExternoEmitidoEn: emitido(9) });
    await sincronizarSuscritos(srv);
    await eventos.esperar("notice.created");
    await bd.update(servidoresMcp).set({ tokenExternoEmitidoEn: emitido(2) });
    await sincronizarSuscritos(srv);
    const act = await eventos.esperar("notice.updated");
    expect(JSON.parse(act!.datos).notice).toMatchObject({
      severity: "critical",
      data: { days: 2 },
    });
    corte.abort();
  });

  it("los cambios que detecta GET /notices llegan también a las OTRAS pestañas", async () => {
    // Las dos pestañas inician sesión ANTES de activar el 2FA (con 2FA el acceso pide un código).
    const pestanaA = await entrar();
    const pestanaB = await entrar();
    await bd.update(user).set({ twoFactorEnabled: true });
    await activarDosFactoresDelTitular(bd);
    const corte = new AbortController();
    const r = await pestanaA.pedir("GET /events", undefined, { crudo: true, señal: corte.signal });
    const eventos = new EventosEscuchados(r.respuesta!.body!.getReader());
    await sin2fa();
    await pestanaB.pedir("GET /notices");
    expect(await eventos.esperar("notice.created")).not.toBeNull();
    corte.abort();
  });

  it("sin nadie con la conexión abierta, la tarea periódica no revisa a nadie", async () => {
    expect(await sincronizarSuscritos(srv)).toBe(0);
  });
});

/* ---- Parte 3: token de administración del MCP multiuso (6.2d) ---- */

describe("avisos del token de administración del MCP (condiciones puras)", () => {
  const estado = (admin: Partial<EstadoMcp["admin_token"]> = {}): EstadoMcp => ({
    admin_token: {
      rotated_at: "2026-12-01T00:00:00.000Z",
      age_days: 7,
      max_age_days: 30,
      overdue: false,
      next_configured: false,
      next_stale: false,
      ...admin,
    },
    in_flight: { total: 0, instagram: 0, webhook: 0, email: 0 },
  });
  const con = (rotadoEn: string | null, est: EstadoMcp | null) =>
    condicionesDe({
      dosFactores: true,
      servidores: [],
      servicioMcp: { rotadoEn, estado: est },
      ahora: AHORA,
    });

  it("sin servicio (o sin ser titular) no hay avisos del MCP", () => {
    expect(condicionesDe({ dosFactores: true, servidores: [], ahora: AHORA })).toEqual([]);
  });

  it("≤30 días: nada; >30: advertencia con los días; >45: crítico", () => {
    expect(con(diasAtras(30), estado())).toEqual([]);
    expect(con(diasAtras(31), estado())[0]).toMatchObject({
      clave: "mcp_token_caducidad",
      tipo: "mcp_admin_token_old",
      severidad: "warn",
      datos: { days: 31 },
    });
    expect(con(diasAtras(45), estado())[0]?.severidad).toBe("warn");
    expect(con(diasAtras(46), estado())[0]?.severidad).toBe("critical");
  });

  it("sin fecha en el panel o en el MCP: avisa de que no se puede avisar", () => {
    expect(claves(con(null, estado()))).toEqual(["mcp_token_sin_fecha"]);
    expect(claves(con(diasAtras(2), estado({ rotated_at: null, age_days: null })))).toEqual([
      "mcp_token_sin_fecha",
    ]);
  });

  it("rotación a medias: aviso; en curso pero reciente: nada", () => {
    expect(claves(con(diasAtras(2), estado({ next_configured: true, next_stale: true })))).toEqual([
      "mcp_rotacion_a_medias",
    ]);
    expect(con(diasAtras(2), estado({ next_configured: true }))).toEqual([]);
  });

  it("si el MCP no responde (estado null) no se inventa nada que dependa de él", () => {
    expect(con(diasAtras(2), null)).toEqual([]);
    expect(claves(con(diasAtras(40), null))).toEqual(["mcp_token_caducidad"]);
  });
});

describe("avisos del token de administración del MCP (con base de datos)", () => {
  let mf: McpMultiusoFalso;
  beforeEach(async () => {
    olvidarEstadoMcp();
    mf = new McpMultiusoFalso();
    await mf.iniciar();
    await registrarServicioMcp(bd, srv.boveda, {
      slug: SLUG_MULTIUSO,
      urlAdmin: mf.url,
      urlMcp: "http://multipurpose-mcp:3000",
      secretoMaestro: MAESTRO_PRUEBA,
    });
  });
  afterEach(async () => {
    await mf.cerrar();
    olvidarEstadoMcp();
  });
  const tipos = async () => (await leerCondiciones(srv, idTitular)).map((c) => c.clave);

  it("el titular con la rotación a medias recibe el aviso", async () => {
    expect(await tipos()).not.toContain("mcp_rotacion_a_medias");
    olvidarEstadoMcp();
    mf.estadoToken.next_configured = true;
    mf.estadoToken.next_stale = true;
    expect(await tipos()).toContain("mcp_rotacion_a_medias");
  });

  it("el token con más de 30 días anotados en el panel avisa; la fecha de hoy, no", async () => {
    expect(await tipos()).not.toContain("mcp_token_caducidad");
    await bd.update(serviciosMcp).set({ rotadoEn: diasAtras(40) });
    const c = (await leerCondiciones(srv, idTitular)).find(
      (x) => x.clave === "mcp_token_caducidad",
    );
    expect(c?.datos["days"]).toBeGreaterThanOrEqual(30);
  });

  it("una persona que no es titular NO recibe avisos del servicio", async () => {
    await bd.update(serviciosMcp).set({ rotadoEn: null });
    expect(await tipos()).toContain("mcp_token_sin_fecha");
    await bd.update(user).set({ rol: "user" });
    expect((await tipos()).filter((k) => k.startsWith("mcp_"))).toEqual([]);
  });

  it("si el MCP está caído no hay aviso de rotación y el resultado se recuerda unos minutos", async () => {
    mf.forzar = { status: 500 };
    expect((await tipos()).filter((k) => k.startsWith("mcp_"))).toEqual([]);
    mf.estadoToken.next_stale = true; // ya no se pregunta: está en la caché
    const antes = mf.peticiones.length;
    await tipos();
    expect(mf.peticiones.length).toBe(antes);
  });
});

describe("aviso de propuestas fallidas de un servidor multiuso (6.5c, lógica pura)", () => {
  const multi: ServidorParaAvisos = {
    ...srvBase,
    id: "m1",
    nombre: "Multi",
    tipo: "multipurpose",
    tokenExternoEmitidoEn: null,
  };
  it("avisa con el número de fallidas y no avisa si no hay o no se pudo consultar", () => {
    const con = (n: number | null | undefined) =>
      condicionesDe({
        dosFactores: true,
        servidores: [{ ...multi, ...(n === undefined ? {} : { propuestasFallidas: n }) }],
        ahora: AHORA,
      });
    expect(con(2)).toEqual([
      {
        clave: "propuestas_fallidas:m1",
        tipo: "jobs_failed",
        severidad: "warn",
        datos: { server_id: "m1", server_name: "Multi", count: 2 },
      },
    ]);
    expect(con(0)).toEqual([]);
    expect(con(null)).toEqual([]);
    expect(con(undefined)).toEqual([]);
  });
  it("un servidor desconectado no da el aviso", () => {
    expect(
      condicionesDe({
        dosFactores: true,
        servidores: [{ ...multi, conectado: false, propuestasFallidas: 3 }],
        ahora: AHORA,
      }),
    ).toEqual([]);
  });
});
