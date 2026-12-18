// @vitest-environment node
// `GET /me/export` (GDPR art. 15 and 20): only what is THEIRS, also with the account suspended, and NEVER secrets or internal notes.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, medidasCuenta, session, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { MAX_EXPORTACIONES_POR_MINUTO } from "@/servidor/http/manejadoresExportacion";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { McpFalso, TOKEN_ADMIN_PRUEBA } from "./mcpFalso";
import { ClientePrueba, CLAVE_PRUEBA, CORREO_TITULAR, crearServidorPrueba } from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrar: () => Promise<void>;
let mcp: McpFalso;
let c: ClientePrueba;
let id: string;
const SECRETO = "valor-secreto-del-token-admin";

beforeEach(async () => {
  ({ srv, bd, cerrar } = await crearServidorPrueba());
  mcp = new McpFalso();
  await mcp.iniciar();
  id = (await bd.select().from(user))[0]!.id;
  await registrarServidorCola(bd, srv.boveda, {
    propietario: id,
    nombre: "Instagram del titular",
    slug: "instagram",
    urlAdmin: mcp.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
  });
  c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrar();
});

describe("GET /me/export", () => {
  it("sin sesión: 401", async () => {
    expect((await new ClientePrueba(srv).pedir("GET /me/export")).status).toBe(401);
  });

  it("entrega mis datos como descarga, sin cachés, y lo audita", async () => {
    const r = await c.pedir("GET /me/export");
    expect(r.status).toBe(200);
    expect(r.cabeceras.get("content-disposition")).toContain("attachment");
    expect(r.cabeceras.get("cache-control")).toBe("no-store");
    expect(r.cuerpo.profile).toMatchObject({ id, email: CORREO_TITULAR });
    expect(r.cuerpo.servers.map((s: { name: string }) => s.name)).toEqual([
      "Instagram del titular",
    ]);
    expect(r.cuerpo.sessions.length).toBeGreaterThan(0);
    expect(
      (await bd.select().from(auditoria)).filter((a) => a.accion === "cuenta.exportar"),
    ).toHaveLength(1);
  });

  it("NO lleva el registro de actividad (intentos fallidos, IP…): eso solo lo ve el titular desde su panel", async () => {
    await new ClientePrueba(srv).pedir("POST /auth/login", {
      email: CORREO_TITULAR,
      password: "mala-clave-larga-1",
    });
    const r = await c.pedir("GET /me/export");
    expect(r.cuerpo.activity_log).toBeUndefined();
    expect(JSON.stringify(r.cuerpo)).not.toContain("login_fallido");
    expect(r.cuerpo).toHaveProperty("admin_permissions");
  });

  it("NUNCA lleva secretos: ni contraseña, ni tokens cifrados, ni huellas, ni el token de la sesión", async () => {
    await c.pedir("POST /gateway-tokens", { name: "mi token", scope: "all" }); // without 2FA: it may be rejected; it does not matter
    const r = await c.pedir("GET /me/export");
    // Only what is DATA is examined (the notes explain what is not included and use those words).
    const texto = JSON.stringify({ ...r.cuerpo, notes: undefined });
    expect(texto).not.toContain(TOKEN_ADMIN_PRUEBA);
    expect(texto).not.toContain(SECRETO);
    expect(texto).not.toMatch(/password|secret|cifrad|huella|token_hash|hash/i);
    expect(texto).not.toContain("jhes_");
    const [s] = await bd.select({ t: session.token }).from(session);
    expect(texto).not.toContain(s!.t);
  });

  it("solo lo mío: otra persona no ve nada del titular en su archivo", async () => {
    const otra = "persona-ajena";
    await bd.insert(user).values({ id: otra, name: "Ajena", email: "ajena@ejemplo.com" });
    const ajena = new ClientePrueba(srv);
    // Without a password there is no session: the isolation check is done through the query (owner = my id).
    const r = await c.pedir("GET /me/export");
    expect(JSON.stringify(r.cuerpo)).not.toContain("ajena@ejemplo.com");
    expect((await ajena.pedir("GET /me/export")).status).toBe(401);
  });

  it("incluye la medida que me afecta con la explicación, pero NUNCA la nota interna del titular", async () => {
    await bd.insert(medidasCuenta).values({
      cuenta: id,
      actor: id,
      huellaCorreo: "h",
      tipo: "suspend",
      categoria: "security",
      explicacion: "Texto que vio la persona",
      notaInterna: "SOLO PARA EL TITULAR",
      estadoAnterior: "active",
      estadoNuevo: "suspended",
    });
    const r = await c.pedir("GET /me/export");
    expect(r.cuerpo.moderation_measures[0]).toMatchObject({
      type: "suspend",
      explanation: "Texto que vio la persona",
    });
    expect(JSON.stringify(r.cuerpo)).not.toContain("SOLO PARA EL TITULAR");
  });

  it("también con la cuenta suspendida (derecho de acceso)", async () => {
    await bd
      .update(user)
      .set({ estado: "suspended", suspendidoEn: new Date() })
      .where(eq(user.id, id));
    const r = await c.pedir("GET /me/export");
    expect(r.status).toBe(200);
    expect(r.cuerpo.profile.status).toBe("suspended");
  });

  it("está limitada: pasado el tope por minuto, 429", async () => {
    for (let i = 0; i < MAX_EXPORTACIONES_POR_MINUTO; i++)
      expect((await c.pedir("GET /me/export")).status).toBe(200);
    const r = await c.pedir("GET /me/export");
    expect(r.status).toBe(429);
    expect(r.cabeceras.get("retry-after")).toBeTruthy();
  });
});
