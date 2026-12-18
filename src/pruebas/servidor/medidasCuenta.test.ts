// @vitest-environment node
// The owner's four manual measures (suspend, reactivate, block, delete) with their real EFFECTS.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import {
  auditoria,
  correosBloqueados,
  medidasCuenta,
  servidoresMcp,
  serviciosMcp,
  session,
  tokensGateway,
  user,
} from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { registrarServicioMcp, SLUG_MULTIUSO } from "@/servidor/mcp/servicioMcp";
import { crearServidorMultiuso } from "@/servidor/mcp/servidorMultiuso";
import { comprobarTodos } from "@/servidor/mcp/salud";
import { conciliarPausaTodas } from "@/servidor/moderacion/pausa";
import { huellaCorreo } from "@/servidor/moderacion/huellaCorreo";
import { generarToken, huellaDe } from "@/servidor/gateway/tokens";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
  ponerAplicacion2fa,
} from "./ayudasHttp";
import { MAESTRO_PRUEBA, McpMultiusoFalso } from "./mcpMultiusoFalso";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let titular: ClientePrueba;
let ana: string;
const CORREO_ANA = "Ana.Lopez@ejemplo.com";

async function crearPersona(correo: string, nombre: string): Promise<string> {
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  const alta = await abierta.api.signUpEmail({
    body: { email: correo, password: CLAVE_PRUEBA, name: nombre },
  });
  await bd.delete(session).where(eq(session.userId, alta.user.id));
  return alta.user.id;
}
async function entrarComo(correo: string): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  expect(
    (await c.pedir("POST /auth/login", { email: correo, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
  return c;
}
const persona = async (id = ana) => (await bd.select().from(user).where(eq(user.id, id)))[0];

const EXPL = "Hemos comprobado contenido que incumple las Condiciones de uso.";
/** A measure: the owner confirms their password (spent with each one) and requests it. */
async function medida(
  accion: "suspend" | "reactivate" | "block" | "delete",
  cuerpo: unknown,
  id = ana,
  cliente = titular,
) {
  await cliente.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
  return cliente.pedir(
    `POST /admin/users/:id/${accion}` as "POST /admin/users/:id/suspend",
    cuerpo,
    {
      params: { id },
    },
  );
}
const susp = (extra = {}) => ({ category: "third_data", explanation: EXPL, ...extra });
const bloq = (extra = {}) => ({ ...susp(), confirm_email: CORREO_ANA, ...extra });
const reac = (outcome: "clear" | "warn" = "clear") => ({ outcome, explanation: EXPL });
const borr = (extra = {}) => ({
  category: "fraud",
  confirm_email: CORREO_ANA,
  evidence_considered: true,
  irreversible: true,
  ...extra,
});

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  titular = await entrarComo(CORREO_TITULAR);
  await activarDosFactoresDelTitular(bd);
  ana = await crearPersona(CORREO_ANA, "Ana");
});
afterEach(() => cerrarBd());

describe("quién puede y con qué garantías", () => {
  it("sin sesión 401; persona normal y delegado 403", async () => {
    expect(
      (
        await new ClientePrueba(srv).pedir("POST /admin/users/:id/suspend", susp(), {
          params: { id: ana },
        })
      ).status,
    ).toBe(401);
    const otra = await crearPersona("otra@ejemplo.com", "Otra");
    const c = await entrarComo("otra@ejemplo.com");
    expect((await medida("suspend", susp(), ana, c)).status).toBe(403);
    await bd.update(user).set({ rol: "admin", twoFactorEnabled: true }).where(eq(user.id, otra));
    await ponerAplicacion2fa(bd, otra);
    expect((await medida("suspend", susp(), ana, c)).status).toBe(403);
    expect((await persona()).estado).toBe("active");
  });

  it("sin confirmar la contraseña: 403 reauth_required", async () => {
    const r = await titular.pedir("POST /admin/users/:id/suspend", susp(), { params: { id: ana } });
    expect([r.status, r.cuerpo.code]).toEqual([403, "reauth_required"]);
    expect((await persona()).estado).toBe("active");
  });

  it("la confirmación se GASTA: la segunda medida exige escribir la contraseña otra vez", async () => {
    await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const uno = await titular.pedir("POST /admin/users/:id/suspend", susp(), {
      params: { id: ana },
    });
    expect(uno.status).toBe(200);
    const dos = await titular.pedir("POST /admin/users/:id/reactivate", reac(), {
      params: { id: ana },
    });
    expect([dos.status, dos.cuerpo.code]).toEqual([403, "reauth_required"]);
    expect((await persona()).estado).toBe("suspended");
  });

  it("sobre uno mismo: 403 cannot_act_on_self", async () => {
    const [t] = await bd.select().from(user).where(eq(user.rol, "owner"));
    const r = await medida("suspend", susp(), t.id);
    expect([r.status, r.cuerpo.code]).toEqual([403, "cannot_act_on_self"]);
  });

  it("persona inexistente: 404; cuerpo con campos de más o mal: 422", async () => {
    expect((await medida("suspend", susp(), "no-existe")).status).toBe(404);
    expect((await medida("suspend", susp({ estado: "blocked" }))).status).toBe(422);
    const r = await medida("suspend", susp({ category: "inventada", explanation: "corta" }));
    expect(r.status).toBe(422);
    expect(r.cuerpo.errors.map((e: { field: string }) => e.field).sort()).toEqual([
      "category",
      "explanation",
    ]);
    expect((await persona()).estado).toBe("active");
  });
});

describe("suspender", () => {
  it("cambia el estado, deja constancia y CORTA sus sesiones", async () => {
    const sesionAna = await entrarComo(CORREO_ANA);
    expect((await sesionAna.pedir("GET /me")).status).toBe(200);
    const r = await medida("suspend", susp({ internal_note: "  nota mía  " }));
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ id: ana, status: "suspended", warnings: 0 });
    const p = await persona();
    expect(p.estado).toBe("suspended");
    expect(p.suspendidoEn).toBeInstanceOf(Date);
    // Their session is no longer valid.
    expect((await sesionAna.pedir("GET /me")).status).toBe(401);
    expect(await bd.select().from(session).where(eq(session.userId, ana))).toHaveLength(0);
    // History (append-only) with what the person saw and the internal note trimmed; fingerprint, not email.
    const [m] = await bd.select().from(medidasCuenta);
    expect(m).toMatchObject({
      cuenta: ana,
      tipo: "suspend",
      categoria: "third_data",
      explicacion: EXPL,
      notaInterna: "nota mía",
      estadoAnterior: "active",
      estadoNuevo: "suspended",
    });
    expect(m.huellaCorreo).toBe(huellaCorreo(srv.claveSello, CORREO_ANA));
    expect(JSON.stringify(m)).not.toContain("ejemplo.com");
  });

  it("suspender dos veces: 409 y el historial no crece", async () => {
    await medida("suspend", susp());
    const r = await medida("suspend", susp());
    expect([r.status, r.cuerpo.code]).toEqual([409, "invalid_transition"]);
    expect(await bd.select().from(medidasCuenta)).toHaveLength(1);
  });

  it("deja el token de gateway sin revocar (la fecha de suspensión ya lo frena y al reactivar sigue valiendo)", async () => {
    await bd.insert(tokensGateway).values({
      propietario: ana,
      nombre: "t",
      huella: huellaDe(generarToken()),
      todos: true,
    });
    await medida("suspend", susp());
    expect((await bd.select().from(tokensGateway))[0].revocadoEn).toBeNull();
  });

  it("la auditoría anota quién, qué y cuándo, SIN el correo ni los textos", async () => {
    await medida("suspend", susp({ internal_note: "secreto-interno" }));
    const filas = (await bd.select().from(auditoria)).filter(
      (f) => f.accion === "cuenta.suspender",
    );
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      propietario: ana,
      detalles: { categoria: "third_data", de: "active", a: "suspended", avisos: 0 },
    });
    const todo = JSON.stringify(filas);
    for (const prohibido of ["ejemplo.com", "secreto-interno", EXPL])
      expect(todo).not.toContain(prohibido);
  });
});

describe("bloquear", () => {
  it("desde «activa» una categoría NO crítica: 409 (hay que suspender antes)", async () => {
    const r = await medida("block", bloq());
    expect([r.status, r.cuerpo.code]).toEqual([409, "block_requires_suspension"]);
  });

  it("desde «activa» con categoría CRÍTICA salta directo", async () => {
    const r = await medida("block", bloq({ category: "security" }));
    expect([r.status, r.cuerpo.status]).toEqual([200, "blocked"]);
    expect((await persona()).suspendidoEn).toBeInstanceOf(Date);
  });

  it("exige escribir el correo (sin distinguir mayúsculas); si no coincide, 422 y no cambia nada", async () => {
    await medida("suspend", susp());
    const mal = await medida("block", bloq({ confirm_email: "otro@ejemplo.com" }));
    expect(mal.status).toBe(422);
    expect(mal.cuerpo.errors).toEqual([{ field: "confirm_email", code: "mismatch" }]);
    expect((await persona()).estado).toBe("suspended");
    const bien = await medida("block", bloq({ confirm_email: CORREO_ANA.toUpperCase() }));
    expect(bien.status).toBe(200);
    expect((await persona()).estado).toBe("blocked");
  });

  it("al bloquear desde «suspendida» conserva la fecha de la suspensión", async () => {
    await medida("suspend", susp());
    const antes = (await persona()).suspendidoEn;
    await medida("block", bloq());
    expect((await persona()).suspendidoEn).toEqual(antes);
  });
});

describe("reactivar", () => {
  it("sin aviso: vuelve a activa y sin fecha de suspensión", async () => {
    await medida("suspend", susp());
    const r = await medida("reactivate", reac("clear"));
    expect(r.cuerpo).toMatchObject({ status: "active", warnings: 0 });
    expect(await persona()).toMatchObject({ estado: "active", suspendidoEn: null, avisosN: 0 });
  });

  it("con aviso: suma uno; con 2 vigentes el tercero NO se reactiva (409) pero sí se puede bloquear", async () => {
    await medida("suspend", susp());
    expect((await medida("reactivate", reac("warn"))).cuerpo.warnings).toBe(1);
    await medida("suspend", susp());
    expect((await medida("reactivate", reac("warn"))).cuerpo.warnings).toBe(2);
    await medida("suspend", susp());
    const r = await medida("reactivate", reac("warn"));
    expect([r.status, r.cuerpo.code]).toEqual([409, "third_warning_blocks"]);
    expect((await persona()).estado).toBe("suspended");
    expect((await medida("block", bloq())).status).toBe(200);
  });

  it("una cuenta activa no se «reactiva»: 409", async () => {
    expect((await medida("reactivate", reac())).status).toBe(409);
  });

  it("desde «bloqueada» (reclamación estimada) también", async () => {
    await medida("block", bloq({ category: "fraud" }));
    expect((await medida("reactivate", reac())).cuerpo.status).toBe("active");
  });
});

describe("borrar", () => {
  it("solo si está bloqueada, y pide las dos casillas y el correo", async () => {
    expect((await medida("delete", borr())).status).toBe(409); // active
    await medida("suspend", susp());
    expect((await medida("delete", borr())).status).toBe(409); // suspended
    await medida("block", bloq());
    expect((await medida("delete", borr({ irreversible: false }))).status).toBe(422);
    expect((await medida("delete", borr({ evidence_considered: undefined }))).status).toBe(422);
    expect((await medida("delete", borr({ confirm_email: "x@y.com" }))).status).toBe(422);
    expect(await persona()).toBeDefined();
  });

  it("borra la cuenta y lo suyo, pero CONSERVA la evidencia mínima: huella del correo, categoría y motivo", async () => {
    const sesionAna = await entrarComo(CORREO_ANA);
    void sesionAna;
    await medida("suspend", susp());
    await medida("block", bloq());
    const r = await medida("delete", borr({ internal_note: "estafa evidente" }));
    expect(r.cuerpo).toMatchObject({ id: ana, deleted: true });
    expect(await persona()).toBeUndefined();
    expect(await bd.select().from(session).where(eq(session.userId, ana))).toHaveLength(0);
    // The history (without FK) and the blocked fingerprint remain; never the plaintext email.
    const historial = await bd.select().from(medidasCuenta);
    expect(historial.map((m) => m.tipo)).toEqual(
      expect.arrayContaining(["suspend", "block", "delete"]),
    );
    const h = huellaCorreo(srv.claveSello, CORREO_ANA);
    expect(historial.every((m) => m.cuenta === ana && m.huellaCorreo === h)).toBe(true);
    const [bloqueado] = await bd.select().from(correosBloqueados);
    expect(bloqueado).toMatchObject({ huella: h, categoria: "fraud" });
    const todo = JSON.stringify([historial, bloqueado, await bd.select().from(auditoria)]);
    expect(todo.toLowerCase()).not.toContain("ana.lopez");
    // The fingerprint is the same even if the email is written with other capitals…
    expect(huellaCorreo(srv.claveSello, "ANA.LOPEZ@EJEMPLO.COM")).toBe(h);
    // …and it is NOT a plain SHA-256 (it cannot be "guessed" without the key).
    expect(h).not.toBe(
      (await import("node:crypto"))
        .createHash("sha256")
        .update(CORREO_ANA.toLowerCase())
        .digest("hex"),
    );
  });

  describe("con un servidor multiuso en el MCP", () => {
    let mcp: McpMultiusoFalso;
    beforeEach(async () => {
      mcp = new McpMultiusoFalso();
      mcp.perfilesUnicos = true;
      await mcp.iniciar();
      await registrarServicioMcp(bd, srv.boveda, {
        slug: SLUG_MULTIUSO,
        urlAdmin: mcp.url,
        urlMcp: "http://multipurpose-mcp:3000",
        secretoMaestro: MAESTRO_PRUEBA,
      });
      await crearServidorMultiuso(
        srv,
        { propietario: ana, nombre: "Tienda", categoria: "social" },
        20,
      );
      await medida("suspend", susp());
      await medida("block", bloq());
    });
    afterEach(() => mcp.cerrar());

    it("antes de borrar se da de baja su perfil en el MCP", async () => {
      expect(mcp.perfilesVivos.size).toBe(1);
      expect((await medida("delete", borr())).status).toBe(200);
      expect(mcp.perfilesVivos.size).toBe(0);
      expect(await bd.select().from(servidoresMcp)).toHaveLength(0);
    });

    it("si el MCP NO contesta: 502 y NO se borra nada (ni la cuenta ni la huella)", async () => {
      await mcp.cerrar();
      const r = await medida("delete", borr());
      expect(r.status).toBe(502);
      expect(await persona()).toBeDefined();
      expect(await bd.select().from(correosBloqueados)).toHaveLength(0);
      expect((await bd.select().from(medidasCuenta)).map((m) => m.tipo)).not.toContain("delete");
    });
  });
});

describe("pausa de los servidores al suspender, bloquear o reactivar (P-1)", () => {
  let mcp: McpMultiusoFalso;
  let perfil: string;
  const fila = async () => (await bd.select().from(servidoresMcp))[0];
  beforeEach(async () => {
    mcp = new McpMultiusoFalso();
    mcp.perfilesUnicos = true;
    await mcp.iniciar();
    await registrarServicioMcp(bd, srv.boveda, {
      slug: SLUG_MULTIUSO,
      urlAdmin: mcp.url,
      urlMcp: "http://multipurpose-mcp:3000",
      secretoMaestro: MAESTRO_PRUEBA,
    });
    ({ perfilMcp: perfil } = await crearServidorMultiuso(
      srv,
      { propietario: ana, nombre: "Tienda", categoria: "social" },
      20,
    ));
  });
  afterEach(() => mcp.cerrar());

  it("suspender PAUSA el perfil en el MCP y lo anota; reactivar lo reanuda", async () => {
    const r = await medida("suspend", susp());
    expect(r.status).toBe(200);
    expect((r.cuerpo as { servers_pending: number }).servers_pending).toBe(0);
    expect(mcp.pausados.has(perfil)).toBe(true);
    expect((await fila()).pausadoEn).not.toBeNull();
    // Temporary: the server is still there (neither cancelled nor deleted).
    expect(mcp.perfilesVivos.has(perfil)).toBe(true);
    expect((await medida("reactivate", reac())).status).toBe(200);
    expect(mcp.pausados.has(perfil)).toBe(false);
    expect((await fila()).pausadoEn).toBeNull();
  });

  it("la pausa general de la persona pausa su perfil en el MCP; quitarla lo reanuda (y suspendida sigue pausado)", async () => {
    const c = await entrarComo(CORREO_ANA);
    const on = await c.pedir("PUT /me/settings", { preferences: { pause: { active: true } } });
    expect(on.status).toBe(200);
    expect(mcp.pausados.has(perfil)).toBe(true);
    expect((await fila()).pausadoEn).not.toBeNull();
    // Lifting it resumes, unless the ACCOUNT is suspended (moderation rules).
    const off = await c.pedir("PUT /me/settings", { preferences: { pause: { active: false } } });
    expect(off.status).toBe(200);
    expect(mcp.pausados.has(perfil)).toBe(false);
    // The periodic reconciler also applies it if the MCP was not up when saving.
    await c.pedir("PUT /me/settings", { preferences: { pause: { active: true } } });
    await bd.update(servidoresMcp).set({ pausadoEn: null });
    mcp.pausados.clear();
    expect(await conciliarPausaTodas(srv)).toMatchObject({ pausados: 1 });
    expect(mcp.pausados.has(perfil)).toBe(true);
  });

  it("bloquear también pausa, y NO borra nada (evidencia)", async () => {
    await medida("suspend", susp());
    expect((await medida("block", bloq())).status).toBe(200);
    expect(mcp.pausados.has(perfil)).toBe(true);
    expect(mcp.perfilesVivos.has(perfil)).toBe(true);
    expect(await bd.select().from(servidoresMcp)).toHaveLength(1);
  });

  it("si el MCP no contesta, la suspensión VALE, se avisa y el reintento periódico la completa", async () => {
    await mcp.cerrar();
    const r = await medida("suspend", susp());
    expect(r.status).toBe(200);
    expect((r.cuerpo as { servers_pending: number }).servers_pending).toBe(1);
    expect((await persona()).estado).toBe("suspended");
    expect((await fila()).pausadoEn).toBeNull();
    const acciones = (await bd.select().from(auditoria)).map((a) => a.accion);
    expect(acciones).toContain("cuenta.pausa_pendiente");
    // The MCP comes back (the same port cannot be reused: another is started and the service is pointed at it).
    const otro = new McpMultiusoFalso();
    otro.perfilesUnicos = true;
    await otro.iniciar();
    otro.perfilesVivos.add(perfil);
    await bd.update(serviciosMcp).set({ urlAdmin: otro.url });
    const hecho = await conciliarPausaTodas(srv);
    expect(hecho).toMatchObject({ pausados: 1, pendientes: 0 });
    expect(otro.pausados.has(perfil)).toBe(true);
    expect((await fila()).pausadoEn).not.toBeNull();
    // Already reconciled: another pass calls nobody.
    const antes = otro.peticiones.length;
    expect(await conciliarPausaTodas(srv)).toMatchObject({ pausados: 0, reanudados: 0 });
    expect(otro.peticiones.length).toBe(antes);
    await otro.cerrar();
  });

  it("la comprobación periódica de salud también concilia", async () => {
    await mcp.cerrar();
    await medida("suspend", susp());
    const otro = new McpMultiusoFalso();
    otro.perfilesUnicos = true;
    await otro.iniciar();
    otro.perfilesVivos.add(perfil);
    await bd.update(serviciosMcp).set({ urlAdmin: otro.url });
    await comprobarTodos(srv);
    expect(otro.pausados.has(perfil)).toBe(true);
    await otro.cerrar();
  });

  it("bloquear desactiva sus servidores de TERCEROS y reactivar la cuenta NO los rehabilita", async () => {
    await bd.insert(servidoresMcp).values({
      id: "00000000-0000-4000-8000-000000000001",
      propietario: ana,
      nombre: "Externo",
      slug: "externo",
      origen: "external",
      tipo: "generic",
    });
    const ext = async () =>
      (await bd.select().from(servidoresMcp)).find((x) => x.origen === "external");
    // Suspending (temporary) does not touch them.
    await medida("suspend", susp());
    expect((await ext())?.desactivadoPorTitular).toBe(false);
    await medida("block", bloq());
    expect((await ext())?.desactivadoPorTitular).toBe(true);
    await medida("reactivate", reac());
    expect((await persona()).estado).toBe("active");
    expect((await ext())?.desactivadoPorTitular).toBe(true);
  });

  it("los servidores de OTRA persona no se tocan", async () => {
    const bea = await crearPersona("bea@ejemplo.com", "Bea");
    const suyo = await crearServidorMultiuso(
      srv,
      { propietario: bea, nombre: "Blog", categoria: "social" },
      20,
    );
    await medida("suspend", susp());
    expect(mcp.pausados.has(suyo.perfilMcp)).toBe(false);
  });
});

describe("concurrencia", () => {
  it("dos suspensiones a la vez sobre la misma cuenta: una gana y la otra recibe 409", async () => {
    await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    // Two owner "browsers" with their own confirmation. (With 2FA on, login would ask for a second
    // step, so it is removed for a moment just to open the second session.)
    await bd.update(user).set({ twoFactorEnabled: false }).where(eq(user.rol, "owner"));
    const otro = await entrarComo(CORREO_TITULAR);
    await activarDosFactoresDelTitular(bd);
    await otro.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const [a, b] = await Promise.all([
      titular.pedir("POST /admin/users/:id/suspend", susp(), { params: { id: ana } }),
      otro.pedir("POST /admin/users/:id/suspend", susp(), { params: { id: ana } }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await bd.select().from(medidasCuenta)).toHaveLength(1);
  });
});
