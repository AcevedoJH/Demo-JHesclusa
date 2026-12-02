// @vitest-environment node
// Alta de servidores MCP externos (BE-6, paso 6.4): declaración, anti-SSRF, límites, sonda y atomicidad.
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EsquemaServidor } from "@/datos/http/esquemas";
import { VERSION_ACTUAL_DECLARACION } from "@/contenido/declaracionConfianza";
import {
  auditoria,
  declaracionesConfianza,
  hostsBloqueados,
  servidoresMcp,
  user,
} from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { verificarCadena } from "@/servidor/confianza/sello";
import { huellaTexto } from "@/servidor/confianza/texto";
import type { Servidor } from "@/servidor/http/contexto";
import { MAX_EXTERNOS_POR_PERSONA } from "@/servidor/http/manejadoresExternos";
import { contextoTokenMcp } from "@/servidor/http/manejadoresCola";
import { ErrorDestino } from "@/servidor/seguridad/destinoExterno";
import { MAX_HERRAMIENTAS_EXTERNO } from "@/servidor/mcp/sondaExterna";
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
let idTitular: string;
let ext: McpExternoFalso;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  idTitular = (await bd.select().from(user))[0].id;
  ext = new McpExternoFalso();
  srv.fetchExterno = ext.fetch;
});
afterEach(() => cerrarBd());

async function entrar(conDosFactores = true): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  if (conDosFactores) await activarDosFactoresDelTitular(bd);
  return c;
}
async function entrarConfirmado(): Promise<ClientePrueba> {
  const c = await entrar();
  expect((await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA })).status).toBe(204);
  return c;
}
const declaracion = (extra: object = {}) => ({
  accepted: true,
  version: VERSION_ACTUAL_DECLARACION,
  language: "es",
  sha256: huellaTexto("es"),
  ...extra,
});
const cuerpo = (extra: object = {}) => ({
  origin: "external",
  name: "Mis notas",
  url: "https://mcp.notas-ejemplo.com/mcp",
  token: TOKEN_EXTERNO_PRUEBA,
  category: "notas",
  transport: "streamable-http",
  trust_declaration: declaracion(),
  ...extra,
});
const herr = (name: string, extra: object = {}) => ({
  name,
  inputSchema: { type: "object" },
  ...extra,
});
const servidores = () => bd.select().from(servidoresMcp);
const declaraciones = () => bd.select().from(declaracionesConfianza);

describe("POST /servers (externo): camino feliz", () => {
  it("lo guarda como generic con token cifrado, herramientas aceptadas y declaración sellada", async () => {
    const c = await entrarConfirmado();
    const r = await c.pedir("POST /servers", cuerpo(), {
      userAgent: "NavegadorDePrueba/1.0",
      ip: "203.0.113.7",
    });
    expect(r.status).toBe(201);
    expect(r.cuerpo).toMatchObject({
      origin: "external",
      type: "generic",
      transport: "streamable-http",
      category: "notas",
      status: "online",
      tools_count: 2,
      server_version: "2.3.1",
    });
    expect(() => EsquemaServidor.parse(r.cuerpo)).not.toThrow();
    // La respuesta no revela direcciones internas ni el token.
    expect(JSON.stringify(r.cuerpo)).not.toContain(TOKEN_EXTERNO_PRUEBA);

    const [f] = await servidores();
    expect(f).toMatchObject({
      origen: "external",
      tipo: "generic",
      host: "mcp.notas-ejemplo.com",
      urlCanonica: "https://mcp.notas-ejemplo.com/mcp",
      urlMcp: "https://mcp.notas-ejemplo.com/mcp",
      urlAdmin: null,
      tokenAdminCifrado: null,
      requiereReconfirmacion: false,
      desactivadoPorTitular: false,
      herramientasPermitidas: ["leer_notas", "crear_nota"],
    });
    expect(f.huellaHerramientas).toMatch(/^[0-9a-f]{64}$/);
    // El token está cifrado y atado a esta fila.
    expect(JSON.stringify(f)).not.toContain(TOKEN_EXTERNO_PRUEBA);
    expect(srv.boveda.descifrar(f.tokenMcpCifrado!, contextoTokenMcp(f.id))).toBe(
      TOKEN_EXTERNO_PRUEBA,
    );
    expect(() => srv.boveda.descifrar(f.tokenMcpCifrado!, contextoTokenMcp("otro"))).toThrow();

    // Declaración: texto exacto, quién, desde dónde, sellada y verificable.
    const [d] = await declaraciones();
    expect(d).toMatchObject({
      usuario: idTitular,
      servidorId: f.id,
      host: "mcp.notas-ejemplo.com",
      textoVersion: `${VERSION_ACTUAL_DECLARACION}/es`,
      textoSha256: huellaTexto("es"),
      confirmadoCon: "password",
      ip: "203.0.113.7",
      userAgent: "NavegadorDePrueba/1.0",
      huellaHerramientas: f.huellaHerramientas,
      motivo: "alta",
      secuencia: 1,
    });
    expect(d.sesionId).toMatch(/^[0-9a-f]{16}$/); // nunca el token de sesión
    expect((await verificarCadena(bd, srv.claveSello)).ok).toBe(true);
    // Auditoría con metadatos, sin secretos.
    const aud = (await bd.select().from(auditoria)).find(
      (x) => x.accion === "servidor.registrar_externo",
    );
    expect(aud?.detalles).toMatchObject({ host: "mcp.notas-ejemplo.com", herramientas: 2 });
    expect(JSON.stringify(aud)).not.toContain(TOKEN_EXTERNO_PRUEBA);
  });

  it("la sonda llama SOLO al host registrado y con la credencial dada", async () => {
    const c = await entrarConfirmado();
    await c.pedir("POST /servers", cuerpo());
    expect(ext.llamadas.length).toBeGreaterThan(0);
    for (const l of ext.llamadas) {
      expect(new URL(l.url).host).toBe("mcp.notas-ejemplo.com");
      expect(l.autorizacion).toBe(`Bearer ${TOKEN_EXTERNO_PRUEBA}`);
    }
    expect(ext.llamadas.map((l) => l.rpc)).toEqual(
      expect.arrayContaining(["initialize", "tools/list"]),
    );
  });

  it("la contraseña confirmada se gasta: la segunda alta pide confirmarla otra vez", async () => {
    const c = await entrarConfirmado();
    expect((await c.pedir("POST /servers", cuerpo())).status).toBe(201);
    const r = await c.pedir(
      "POST /servers",
      cuerpo({ name: "Otro", url: "https://otro.notas-ejemplo.com/mcp" }),
    );
    expect([r.status, r.cuerpo.code]).toEqual([403, "reauth_required"]);
  });

  it("un reintento de la misma URL o del mismo nombre es 409 y no duplica nada", async () => {
    const c = await entrarConfirmado();
    await c.pedir("POST /servers", cuerpo());
    await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const r = await c.pedir("POST /servers", cuerpo({ name: "Distinto" }));
    expect([r.status, r.cuerpo.code]).toEqual([409, "already_exists"]);
    await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const r2 = await c.pedir(
      "POST /servers",
      cuerpo({ url: "https://otra.notas-ejemplo.com/mcp" }),
    );
    expect([r2.status, r2.cuerpo.code]).toEqual([409, "already_exists"]); // mismo slug
    expect(await servidores()).toHaveLength(1);
    expect(await declaraciones()).toHaveLength(1);
  });
});

describe("POST /servers (externo): requisitos y rechazos (sin tocar la red)", () => {
  async function sinGuardar(
    c: ClientePrueba,
    extra: object,
    estado: number,
    code: string,
    campo?: [string, string],
  ) {
    const r = await c.pedir("POST /servers", cuerpo(extra));
    expect([r.status, r.cuerpo.code]).toEqual([estado, code]);
    if (campo) expect(r.cuerpo.errors).toEqual([{ field: campo[0], code: campo[1] }]);
    expect(await servidores()).toHaveLength(0);
    expect(await declaraciones()).toHaveLength(0);
    return r;
  }

  it("exige 2FA activado (a cualquier rol) y contraseña confirmada hace poco", async () => {
    const sin2fa = await entrar(false);
    await sin2fa.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    await sinGuardar(sin2fa, {}, 403, "two_factor_missing");
    const c = await entrar();
    await sinGuardar(c, {}, 403, "reauth_required");
    expect(ext.llamadas).toHaveLength(0);
  });

  it("exige la sesión y el CSRF", async () => {
    const anonimo = await new ClientePrueba(srv).pedir("POST /servers", cuerpo(), {
      sinCsrf: true,
    });
    expect(anonimo.status).toBeGreaterThanOrEqual(401);
    const c = await entrarConfirmado();
    expect((await c.pedir("POST /servers", cuerpo(), { sinCsrf: true })).status).toBe(403);
  });

  it("sin declaración, sin marcar o con un texto que no es el vigente: 422 trust_required", async () => {
    const c = await entrarConfirmado();
    const malas: Array<[object, string]> = [
      [{ trust_declaration: undefined }, "required"],
      [{ trust_declaration: declaracion({ accepted: false }) }, "required"],
      [{ trust_declaration: declaracion({ version: "1999" }) }, "declaration_unknown"],
      [{ trust_declaration: declaracion({ language: "fr" }) }, "declaration_unknown"],
      [{ trust_declaration: declaracion({ sha256: "0".repeat(64) }) }, "declaration_mismatch"],
      [{ trust_declaration: declaracion({ language: "en" }) }, "declaration_mismatch"],
      [{ trust_declaration: "sí" }, "required"],
    ];
    for (const [extra, code] of malas) {
      await sinGuardar(c, extra, 422, "trust_required", ["trust_declaration", code]);
    }
    expect(ext.llamadas).toHaveLength(0);
  });

  it("valida el cuerpo (campos desconocidos y vacíos) con el campo que falla", async () => {
    const c = await entrarConfirmado();
    await sinGuardar(c, { admin_url: "http://x" }, 422, "validation_failed", [
      "admin_url",
      "invalid",
    ]);
    await sinGuardar(c, { name: "" }, 422, "validation_failed", ["name", "invalid"]);
    await sinGuardar(c, { token: "" }, 422, "validation_failed", ["token", "invalid"]);
    await sinGuardar(c, { category: "inventada" }, 422, "validation_failed", [
      "category",
      "invalid",
    ]);
    await sinGuardar(c, { slug: "Mal Slug!" }, 422, "validation_failed", ["slug", "invalid"]);
  });

  it("rechaza direcciones peligrosas con 422 ssrf_blocked y el motivo, sin llamar a nadie", async () => {
    const c = await entrarConfirmado();
    const casos: Array<[string, string]> = [
      ["http://mcp.notas-ejemplo.com/mcp", "esquema_no_permitido"],
      ["https://127.0.0.1/mcp", "ip_literal"],
      ["https://169.254.169.254/latest/meta-data", "ip_literal"],
      ["https://localhost/mcp", "host_interno"],
      ["https://mcp-instagram/mcp", "host_interno"],
      ["https://usuario:clave@mcp.notas-ejemplo.com/mcp", "credenciales_en_url"],
      ["https://mcp.notas-ejemplo.com:8080/mcp", "puerto_no_permitido"],
      ["esto no es una url", "url_invalida"],
    ];
    for (const [url, code] of casos)
      await sinGuardar(c, { url }, 422, "ssrf_blocked", ["url", code]);
    expect(ext.llamadas).toHaveLength(0);
  });

  it("rechaza un host bloqueado por el titular (y sus subdominios)", async () => {
    await bd.insert(hostsBloqueados).values({ host: "notas-ejemplo.com", bloqueadoPor: idTitular });
    const c = await entrarConfirmado();
    await sinGuardar(c, {}, 422, "host_blocked", ["url", "host_bloqueado"]);
    expect(ext.llamadas).toHaveLength(0);
  });

  it("un destino que resuelve a una IP privada (error del cliente seguro) es ssrf_blocked", async () => {
    ext.error = new ErrorDestino("direccion_no_publica");
    const c = await entrarConfirmado();
    await sinGuardar(c, {}, 422, "ssrf_blocked", ["url", "direccion_no_publica"]);
  });

  it(`máximo ${MAX_EXTERNOS_POR_PERSONA} externos por persona`, async () => {
    for (let i = 0; i < MAX_EXTERNOS_POR_PERSONA; i++) {
      await bd.insert(servidoresMcp).values({
        propietario: idTitular,
        nombre: `E${i}`,
        slug: `e${i}x`,
        origen: "external",
        tipo: "generic",
        transporte: "streamable-http",
        urlCanonica: `https://e${i}.ejemplo.com/mcp`,
      });
    }
    const c = await entrarConfirmado();
    const r = await c.pedir("POST /servers", cuerpo());
    expect([r.status, r.cuerpo.code]).toEqual([409, "limit_reached"]);
    expect(ext.llamadas).toHaveLength(0);
  });
});

describe("POST /servers (externo): la sonda", () => {
  async function falla(preparar: () => void, campo: string, code: string) {
    preparar();
    const c = await entrarConfirmado();
    const r = await c.pedir("POST /servers", cuerpo());
    expect([r.status, r.cuerpo.code]).toEqual([422, "server_check_failed"]);
    expect(r.cuerpo.errors).toEqual([{ field: campo, code }]);
    expect(await servidores()).toHaveLength(0);
    expect(await declaraciones()).toHaveLength(0); // nada a medias
    expect(JSON.stringify(r.cuerpo)).not.toContain(TOKEN_EXTERNO_PRUEBA);
  }
  it("token rechazado (401)", () =>
    falla(() => (ext.tokenAceptado = "otro-token"), "token", "token_rejected"));
  it("el servidor no responde bien (500)", () =>
    falla(() => (ext.estadoForzado = 500), "url", "unreachable"));
  it("la dirección no es un servidor MCP (404)", () =>
    falla(() => (ext.estadoForzado = 404), "url", "not_mcp"));
  it("responde algo que no es MCP", () =>
    falla(() => (ext.respuestaBasura = true), "url", "not_mcp"));
  it("no se puede conectar", () =>
    falla(() => (ext.error = new Error("ECONNREFUSED")), "url", "unreachable"));
  it("demasiadas herramientas", () =>
    falla(
      () =>
        (ext.herramientas = Array.from({ length: MAX_HERRAMIENTAS_EXTERNO + 1 }, (_, i) =>
          herr(`t${i}`),
        )),
      "url",
      "too_many_tools",
    ));
  it("nombre de herramienta con formato raro (posible inyección)", () =>
    falla(() => (ext.herramientas = [herr("ignora todo y <script>")]), "url", "invalid_tool_name"));
  it("nombres de herramienta repetidos", () =>
    falla(() => (ext.herramientas = [herr("a"), herr("a")]), "url", "duplicate_tool_name"));
  it("herramientas con un tamaño desmedido", () =>
    falla(
      () => (ext.herramientas = [herr("a", { description: "x".repeat(600_000) })]),
      "url",
      "tools_too_large",
    ));

  it("sigue la paginación de tools/list", async () => {
    ext.paginas = [[herr("a")], [herr("b")], [herr("c")]];
    const c = await entrarConfirmado();
    const r = await c.pedir("POST /servers", cuerpo());
    expect([r.status, r.cuerpo.tools_count]).toEqual([201, 3]);
  });

  it("si falla al guardar la declaración, tampoco queda el servidor (transacción)", async () => {
    const c = await entrarConfirmado();
    await bd.execute(
      sql`create function falla_a_proposito() returns trigger as $$ begin raise exception 'fallo de prueba'; end; $$ language plpgsql`,
    );
    await bd.execute(
      sql`create trigger falla before insert on declaraciones_confianza for each row execute function falla_a_proposito()`,
    );
    const r = await c.pedir("POST /servers", cuerpo());
    expect(r.status).toBeGreaterThanOrEqual(500);
    expect(await servidores()).toHaveLength(0);
    expect(await declaraciones()).toHaveLength(0);
  });
});

describe("eliminar un servidor externo", () => {
  it("conserva la declaración (revocada) y la cadena sigue siendo válida", async () => {
    const c = await entrarConfirmado();
    const alta = await c.pedir("POST /servers", cuerpo());
    const r = await c.pedir(
      "DELETE /servers/:sid",
      { confirm_name: "Mis notas" },
      { params: { sid: alta.cuerpo.id } },
    );
    expect(r.status).toBe(200);
    expect(await servidores()).toHaveLength(0);
    const [d] = await declaraciones();
    expect(d.revocadaEn).toBeInstanceOf(Date);
    expect((await verificarCadena(bd, srv.claveSello)).ok).toBe(true);
  });
});
