// @vitest-environment node
// BE-12 · a5: señal de posible evasión de una penalización por coincidencia de IP (doc 11 §12.4).
// Garantías: solo SEÑAL (nunca bloquea), nada de IP en claro en la base de datos, el titular la revisa.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import { huellasPenalizacion, senalesEvasion, session, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { formasDeIp, huellasDeIp } from "@/servidor/moderacion/huellaIp";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
} from "./ayudasHttp";

describe("huellas de IP (puro)", () => {
  it("IPv4: exacta y red /24; IPv4 mapeada en IPv6 es la misma", () => {
    expect(formasDeIp("203.0.113.7")).toEqual({ exacta: "v4:203.0.113.7", red: "v4net:203.0.113" });
    expect(formasDeIp("::ffff:203.0.113.7")).toEqual(formasDeIp("203.0.113.7"));
  });
  it("IPv6: la misma dirección escrita de dos maneras da lo mismo; red /64", () => {
    const a = formasDeIp("2001:db8::1")!;
    const b = formasDeIp("2001:0db8:0000:0000:0000:0000:0000:0001")!;
    expect(a).toEqual(b);
    expect(formasDeIp("2001:db8:0:0:ffff::1")!.red).toBe(a.red);
    expect(formasDeIp("2001:db8:1::1")!.red).not.toBe(a.red);
  });
  it("basura, vacío y «desconocida» no producen huella", () => {
    for (const x of ["", "desconocida", "999.1.1.1", "1:2:3", "::1::2", "evil'; drop"])
      expect(formasDeIp(x)).toBeNull();
  });
  it("la huella depende de la clave y no contiene la IP", () => {
    const k1 = Buffer.alloc(32, 1);
    const k2 = Buffer.alloc(32, 2);
    const h = huellasDeIp(k1, "203.0.113.7")!;
    expect(h.exacta).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(h)).not.toContain("203.0.113");
    expect(huellasDeIp(k2, "203.0.113.7")!.exacta).not.toBe(h.exacta);
    expect(h.exacta).not.toBe(h.red);
  });
});

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let titular: ClientePrueba;
let ana: string;
const CORREO_ANA = "ana@ejemplo.com";
const IP_ANA = "203.0.113.7";
const CLAVE_NUEVA = "una-clave-larga-y-segura";

async function entrar(correo: string, ip: string) {
  const c = new ClientePrueba(srv);
  // Ana se creó con CLAVE_PRUEBA; las personas registradas por invitación, con CLAVE_NUEVA.
  const password = correo === CORREO_ANA ? CLAVE_PRUEBA : CLAVE_NUEVA;
  const r = await c.pedir("POST /auth/login", { email: correo, password }, { ip });
  return { c, r };
}
const pedirDesde = (c: ClientePrueba, clave: string, cuerpo: unknown, ip: string) =>
  c.pedir(clave as "POST /auth/register", cuerpo, { ip });

/** El titular invita a `correo` y esa persona se registra desde `ip`. Devuelve su id. */
async function registrarDesde(correo: string, ip: string): Promise<string> {
  const inv = await titular.pedir("POST /admin/invitations", {
    email: correo,
    note: "",
    days: 7,
    role: "user",
    permissions: [],
    role_expires_at: null,
  });
  const anonimo = new ClientePrueba(srv);
  const r = await pedirDesde(
    anonimo,
    "POST /auth/register",
    {
      invitation_token: new URL(inv.cuerpo.link).searchParams.get("i"),
      invitation_code: inv.cuerpo.code,
      email: correo,
      password: CLAVE_NUEVA,
      birth_date: "1990-01-01",
      age_declaration: true,
      terms_accepted: true,
      full_name: "Persona de Prueba",
      identity_declaration: true,
    },
    ip,
  );
  expect(r.status).toBe(201);
  return (await bd.select().from(user).where(eq(user.email, correo)))[0]!.id;
}
async function suspenderAna() {
  await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
  const r = await titular.pedir(
    "POST /admin/users/:id/suspend",
    {
      category: "spam",
      explanation: "Hemos comprobado envíos masivos no solicitados desde tu cuenta.",
    },
    { params: { id: ana } },
  );
  expect(r.status).toBe(200);
}
const senales = (cuenta: string) =>
  bd.select().from(senalesEvasion).where(eq(senalesEvasion.cuenta, cuenta));

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  titular = new ClientePrueba(srv);
  await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  const alta = await abierta.api.signUpEmail({
    body: { email: CORREO_ANA, password: CLAVE_PRUEBA, name: "Ana" },
  });
  ana = alta.user.id;
  await bd.delete(session).where(eq(session.userId, ana));
  // Ana entra desde su IP: queda en la auditoría y en la sesión.
  const { r } = await entrar(CORREO_ANA, IP_ANA);
  expect(r.status).toBe(200);
});
afterEach(() => cerrarBd());

describe("señal de evasión por IP", () => {
  it("guarda huellas (no la IP) al suspender, y no al reactivar", async () => {
    await suspenderAna();
    const filas = await bd.select().from(huellasPenalizacion);
    expect(filas.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(filas)).not.toContain("203.0.113");
    const antes = filas.length;
    await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    await titular.pedir("POST /admin/users/:id/reactivate", {}, { params: { id: ana } });
    expect(await bd.select().from(huellasPenalizacion)).toHaveLength(antes);
  });

  it("nueva cuenta desde la MISMA IP: señal exacta, y el registro NO se bloquea", async () => {
    await suspenderAna();
    const id = await registrarDesde("otra@ejemplo.com", IP_ANA);
    const s = await senales(id);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ nivel: "exact", motivo: "register", revisadaEn: null });
    // La cuenta funciona con normalidad: la señal no limita nada.
    const { c, r } = await entrar("otra@ejemplo.com", "198.51.100.9");
    expect(r.status).toBe(200);
    expect((await c.pedir("GET /me")).status).toBe(200);
  });

  it("misma red pero otra IP: señal más débil (network); otra red: ninguna", async () => {
    await suspenderAna();
    const cerca = await registrarDesde("cerca@ejemplo.com", "203.0.113.200");
    expect((await senales(cerca))[0]).toMatchObject({ nivel: "network" });
    const lejos = await registrarDesde("lejos@ejemplo.com", "198.51.100.77");
    expect(await senales(lejos)).toHaveLength(0);
  });

  it("la ficha da contexto para investigar (BE-12 a6): origen único, invitación tuya y horas desde la medida; sin IP", async () => {
    await suspenderAna();
    const id = await registrarDesde("otra@ejemplo.com", IP_ANA);
    const det = await titular.pedir("GET /admin/users/:id", undefined, { params: { id } });
    expect(det.cuerpo.evasion_context).toEqual({ distinct_sources: 1, invited_by_me: true });
    const h = det.cuerpo.evasion_signals[0].hours_after_measure;
    expect(typeof h).toBe("number");
    expect(Math.abs(h)).toBeLessThan(2);
    // Nada de IP en claro ni huellas en la respuesta.
    expect(JSON.stringify(det.cuerpo)).not.toContain(IP_ANA);
    // Sin señales, no hay contexto.
    const sin = await titular.pedir("GET /admin/users/:id", undefined, { params: { id: ana } });
    expect(sin.cuerpo.evasion_context).toBeNull();
  });

  it("sin penalización previa no hay señales, ni siquiera con la misma IP", async () => {
    const id = await registrarDesde("otra@ejemplo.com", IP_ANA);
    expect(await senales(id)).toHaveLength(0);
  });

  it("en los primeros accesos también se detecta y sube de red a exacta, sin duplicar", async () => {
    await suspenderAna();
    const id = await registrarDesde("cerca@ejemplo.com", "203.0.113.200");
    expect((await senales(id))[0]!.nivel).toBe("network");
    await entrar("cerca@ejemplo.com", IP_ANA);
    const s = await senales(id);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ nivel: "exact", motivo: "register" });
  });

  it("la cuenta penalizada no se señala a sí misma al volver a entrar", async () => {
    await suspenderAna();
    await entrar(CORREO_ANA, IP_ANA);
    expect(await senales(ana)).toHaveLength(0);
  });

  it("el titular ve el aviso en la lista y el detalle, y puede marcarla como revisada una vez", async () => {
    await suspenderAna();
    const id = await registrarDesde("otra@ejemplo.com", IP_ANA);
    const lista = await titular.pedir("GET /admin/users", undefined, { consulta: { q: "otra" } });
    expect(lista.cuerpo.items[0].pending_evasion_signals).toBe(1);
    const det = await titular.pedir("GET /admin/users/:id", undefined, { params: { id } });
    const s = det.cuerpo.evasion_signals[0];
    expect(s).toMatchObject({
      level: "exact",
      reason: "register",
      measure_type: "suspend",
      source_account_id: ana,
      reviewed_at: null,
    });
    const rev = await titular.pedir(
      "POST /admin/evasion-signals/:id/review",
      {},
      { params: { id: s.id } },
    );
    expect(rev.status).toBe(204);
    const otra = await titular.pedir(
      "POST /admin/evasion-signals/:id/review",
      {},
      { params: { id: s.id } },
    );
    expect([otra.status, otra.cuerpo.code]).toEqual([409, "already_reviewed"]);
    const lista2 = await titular.pedir("GET /admin/users", undefined, { consulta: { q: "otra" } });
    expect(lista2.cuerpo.items[0].pending_evasion_signals).toBe(0);
    expect(
      (
        await titular.pedir(
          "POST /admin/evasion-signals/:id/review",
          {},
          { params: { id: crypto.randomUUID() } },
        )
      ).status,
    ).toBe(404);
  });

  it("solo el titular: una persona normal no ve ni revisa señales", async () => {
    await suspenderAna();
    const id = await registrarDesde("otra@ejemplo.com", IP_ANA);
    const [s] = await senales(id);
    const { c } = await entrar("otra@ejemplo.com", "198.51.100.9");
    expect(
      (await c.pedir("POST /admin/evasion-signals/:id/review", {}, { params: { id: s!.id } }))
        .status,
    ).toBe(403);
  });

  it("al BORRAR la cuenta también quedan huellas (la IP sigue sirviendo) y la señal cae con la cuenta nueva", async () => {
    await suspenderAna();
    await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const b = await titular.pedir(
      "POST /admin/users/:id/block",
      {
        category: "fraud",
        explanation: "Hemos comprobado un fraude reiterado desde tu cuenta.",
        confirm_email: CORREO_ANA,
      },
      { params: { id: ana } },
    );
    expect(b.status).toBe(200);
    await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const d = await titular.pedir(
      "POST /admin/users/:id/delete",
      {
        category: "fraud",
        confirm_email: CORREO_ANA,
        evidence_considered: true,
        irreversible: true,
      },
      { params: { id: ana } },
    );
    expect(d.status).toBe(200);
    const id = await registrarDesde("otra@ejemplo.com", IP_ANA);
    // Una señal por cada medida de origen (suspender, bloquear y borrar): la interfaz las agrupa por cuenta.
    expect(await senales(id)).toHaveLength(3);
    await bd.delete(user).where(eq(user.id, id));
    expect(await senales(id)).toHaveLength(0);
  });
});
