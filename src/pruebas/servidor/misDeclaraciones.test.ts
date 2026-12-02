// @vitest-environment node
// «Mis declaraciones» (BE-6, paso 6.7): listado y exportación propios, revocación visible y verificación de la cadena.
import { eq, sql } from "drizzle-orm";
import { comprobarServidor } from "@/servidor/mcp/salud";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { VERSION_ACTUAL_DECLARACION } from "@/contenido/declaracionConfianza";
import { servidoresMcp } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { comandoVerificarDeclaraciones } from "@/servidor/cli/comandos";
import { leerArgumentos } from "@/servidor/cli/argumentos";
import { registrarDeclaracion } from "@/servidor/confianza/sello";
import { huellaTexto } from "@/servidor/confianza/texto";
import type { Servidor } from "@/servidor/http/contexto";
import { poolDe } from "@/servidor/gateway/traductor";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
} from "./ayudasHttp";
import { McpExternoFalso, TOKEN_EXTERNO_PRUEBA } from "./mcpExternoFalso";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let panel: ClientePrueba;
let sid: string;
let ext: McpExternoFalso;
const herr = (name: string) => ({ name, description: "", inputSchema: { type: "object" } });
const declaracion = () => ({
  accepted: true,
  version: VERSION_ACTUAL_DECLARACION,
  language: "es",
  sha256: huellaTexto("es"),
});

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  ext = new McpExternoFalso();
  ext.herramientas = [herr("leer")];
  srv.fetchExterno = ext.fetch;
  panel = new ClientePrueba(srv);
  await panel.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  await panel.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
  const r = await panel.pedir(
    "POST /servers",
    {
      origin: "external",
      name: "Mis notas",
      url: "https://mcp.notas-ejemplo.com/mcp",
      token: TOKEN_EXTERNO_PRUEBA,
      trust_declaration: declaracion(),
    },
    { ip: "203.0.113.7", userAgent: "NavegadorDePrueba/1.0" },
  );
  expect(r.status).toBe(201);
  sid = r.cuerpo.id;
});
afterEach(async () => {
  await poolDe(srv).cerrarTodo();
  await cerrarBd();
});

describe("GET /trust-declarations", () => {
  it("exige sesión", async () => {
    const anonimo = new ClientePrueba(srv);
    expect((await anonimo.pedir("GET /trust-declarations")).status).toBe(401);
    expect((await anonimo.pedir("GET /trust-declarations/export")).status).toBe(401);
  });

  it("lista la declaración firmada sin datos técnicos (IP, agente, sellos)", async () => {
    const r = await panel.pedir("GET /trust-declarations");
    expect(r.status).toBe(200);
    expect(r.cuerpo.items).toHaveLength(1);
    const d = r.cuerpo.items[0];
    expect(d).toMatchObject({
      sequence: 1,
      server_id: sid,
      server_name: "Mis notas",
      host: "mcp.notas-ejemplo.com",
      reason: "alta",
      revoked_at: null,
      text_version: `${VERSION_ACTUAL_DECLARACION}/es`,
    });
    expect(JSON.stringify(d)).not.toMatch(/203\.0\.113|NavegadorDePrueba|seal|hmac/i);
  });

  it("tras reconfirmar hay dos, la más reciente primero", async () => {
    ext.herramientas = [herr("leer"), herr("nueva")];
    const [fila] = await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, sid));
    await comprobarServidor(srv, fila, Date.now());
    await panel.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const rc = await panel.pedir(
      "POST /servers/:sid/reconfirm",
      { trust_declaration: declaracion() },
      { params: { sid } },
    );
    expect(rc.status).toBe(200);
    const r = await panel.pedir("GET /trust-declarations");
    expect(
      r.cuerpo.items.map((d: { sequence: number; reason: string }) => [d.sequence, d.reason]),
    ).toEqual([
      [2, "reconfirmacion"],
      [1, "alta"],
    ]);
  });

  it("al eliminar el servidor la declaración sigue y sale como revocada", async () => {
    await panel.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const del = await panel.pedir(
      "DELETE /servers/:sid",
      { confirm_name: "Mis notas" },
      { params: { sid } },
    );
    expect(del.status).toBe(200);
    const r = await panel.pedir("GET /trust-declarations");
    expect(r.cuerpo.items).toHaveLength(1);
    expect(r.cuerpo.items[0].revoked_at).toEqual(expect.any(String));
  });

  it("solo ve las suyas", async () => {
    await registrarDeclaracion(bd, srv.claveSello, {
      usuario: "otra-persona",
      servidorId: "x",
      servidorNombre: "Ajeno",
      urlCanonica: "https://mcp.ajeno.com/mcp",
      host: "mcp.ajeno.com",
      textoVersion: "v/es",
      textoSha256: "a".repeat(64),
      terminosVersion: "t",
      confirmadoCon: "password",
    });
    const r = await panel.pedir("GET /trust-declarations");
    expect(r.cuerpo.items.map((d: { host: string }) => d.host)).toEqual(["mcp.notas-ejemplo.com"]);
    const e = await panel.pedir("GET /trust-declarations/export");
    expect(JSON.stringify(e.cuerpo)).not.toContain("ajeno");
  });
});

describe("GET /trust-declarations/export", () => {
  it("incluye el texto exacto, la IP, el agente, los sellos y la cadena íntegra", async () => {
    const r = await panel.pedir("GET /trust-declarations/export");
    expect(r.status).toBe(200);
    expect(r.cuerpo.chain_ok).toBe(true);
    const [d] = r.cuerpo.declarations;
    expect(d).toMatchObject({
      ip: "203.0.113.7",
      user_agent: "NavegadorDePrueba/1.0",
      previous_seal: "",
      text_sha256: huellaTexto("es"),
    });
    expect(d.seal).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(d.text.titulo).toEqual(expect.any(String));
    expect(d.tools_fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it("si alguien tocó el registro por fuera de la aplicación, lo dice (chain_ok = false)", async () => {
    await bd.execute(
      sql`alter table declaraciones_confianza disable trigger declaraciones_sin_cambios`,
    );
    await bd.execute(sql`update declaraciones_confianza set host = 'mcp.otro.com'`);
    const r = await panel.pedir("GET /trust-declarations/export");
    expect(r.cuerpo.chain_ok).toBe(false);
  });
});

describe("comando verificar-declaraciones", () => {
  const entorno = (lineas: string[]) => ({
    bd,
    boveda: undefined as never,
    secreto: async () => "",
    authConAltas: () => undefined as never,
    decir: (l: string) => void lineas.push(l),
    claveSello: srv.claveSello,
  });

  it("con el registro intacto lo confirma", async () => {
    const out: string[] = [];
    await comandoVerificarDeclaraciones(entorno(out), leerArgumentos(["verificar-declaraciones"]));
    expect(out.join("\n")).toMatch(/revisadas: 1/);
    expect(out.join("\n")).toMatch(/íntegra/);
  });

  it("se puede limitar a una cuenta por correo", async () => {
    const out: string[] = [];
    await comandoVerificarDeclaraciones(
      entorno(out),
      leerArgumentos(["verificar-declaraciones", "--correo", CORREO_TITULAR.toUpperCase()]),
    );
    expect(out[0]).toMatch(/revisadas: 1/);
    await expect(
      comandoVerificarDeclaraciones(
        entorno([]),
        leerArgumentos(["verificar-declaraciones", "--correo", "nadie@ejemplo.com"]),
      ),
    ).rejects.toThrow(/No hay ninguna cuenta/);
  });

  it("si encuentra una fila alterada, la señala y falla", async () => {
    await bd.execute(
      sql`alter table declaraciones_confianza disable trigger declaraciones_sin_cambios`,
    );
    await bd.execute(sql`update declaraciones_confianza set host = 'mcp.otro.com'`);
    const out: string[] = [];
    await expect(
      comandoVerificarDeclaraciones(entorno(out), leerArgumentos(["verificar-declaraciones"])),
    ).rejects.toThrow(/NO es íntegra/);
    expect(out.join("\n")).toMatch(/posición 1: sello inválido/);
  });
});
