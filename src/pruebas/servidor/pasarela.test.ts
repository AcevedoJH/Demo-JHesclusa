// @vitest-environment node
// Gateway MCP (BE-7, paso 7.3): la puerta `/mcp/<slug>` solo deja pasar a quien trae un token válido y con alcance.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { servidoresMcp, tokensGateway, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { autenticarGateway, REFRESCO_ULTIMO_USO_MS } from "@/servidor/gateway/autenticar";
import { pasarelaMcp } from "@/servidor/gateway/pasarela";
import { generarToken, huellaDe } from "@/servidor/gateway/tokens";
import type { Servidor } from "@/servidor/http/contexto";
import { manejar } from "@/servidor/http/enrutador";
import { RUTAS } from "@/servidor/http/rutas";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { TOKEN_ADMIN_PRUEBA } from "./mcpFalso";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
} from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let idTitular: string;
let idInstagram: string;

const registrar = (propietario: string, nombre: string, slug: string) =>
  registrarServidorCola(bd, srv.boveda, {
    propietario,
    nombre,
    slug,
    urlAdmin: "http://127.0.0.1:1",
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
  });

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  idTitular = (await bd.select().from(user))[0].id;
  ({ id: idInstagram } = await registrar(idTitular, "Instagram RecuperaFit", "instagram"));
});
afterEach(async () => {
  await cerrarBd();
});

/** Entra al panel y crea un token de gateway de verdad (el valor sale una sola vez). */
async function crearToken(scope: "all" | string[] = "all") {
  const c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  const r = await c.pedir("POST /gateway-tokens", { name: "prueba", scope });
  expect(r.status).toBe(201);
  return { c, token: r.cuerpo.token as string, id: r.cuerpo.record.id as string };
}

const llamar = (slug: string, cabeceras: Record<string, string> = {}, metodo = "POST") =>
  pasarelaMcp(
    new Request(`${ORIGEN}/mcp/${slug}`, {
      method: metodo,
      headers: cabeceras,
      body: metodo === "GET" ? undefined : "{}",
    }),
    srv,
    slug,
  );
const con = (token: string) => ({ authorization: `Bearer ${token}` });

describe("sin credencial válida: 401 con «WWW-Authenticate: Bearer» (sin OAuth)", () => {
  it("sin cabecera, con otro esquema, mal formado o desconocido: siempre lo mismo", async () => {
    const valido = (await crearToken()).token;
    const desconocido = generarToken(); // con forma correcta pero que nadie creó
    const casos: Record<string, string>[] = [
      {},
      { authorization: "Basic dXNlcjpwYXNz" },
      { authorization: "Bearer" },
      { authorization: "Bearer corto" },
      { authorization: `Bearer ${valido}x` },
      { authorization: `Bearer ${desconocido}` },
      { authorization: `Bearer ${"a".repeat(48)}` },
    ];
    for (const cab of casos) {
      const r = await llamar("instagram", cab);
      expect(r.status, JSON.stringify(cab)).toBe(401);
      expect(r.headers.get("www-authenticate")).toBe('Bearer realm="hesclusa"');
      expect((await r.json()).code).toBe("unauthenticated");
    }
  });

  it("la cookie de sesión del panel NO vale en el gateway, y un token de gateway NO vale en la API del panel", async () => {
    const { c, token } = await crearToken();
    // Con la cookie del panel pero sin Bearer: 401.
    const conCookie = await llamar("instagram", {
      cookie: c.hucha.cabeceras().get("cookie") ?? "",
    });
    expect(conCookie.status).toBe(401);
    // Con el token de gateway en la API del panel: 401.
    const peticion = new Request(`${ORIGEN}/api/v1/me`, { headers: con(token) });
    expect((await manejar(peticion, srv, RUTAS["GET /me"])).status).toBe(401);
  });

  it("GET /me sin sesión: 401, pero con ?probe=1 responde 200 null (sin error rojo en la consola del visitante)", async () => {
    const sin = await manejar(new Request(`${ORIGEN}/api/v1/me`), srv, RUTAS["GET /me"]);
    expect(sin.status).toBe(401);
    const sondeo = await manejar(new Request(`${ORIGEN}/api/v1/me?probe=1`), srv, RUTAS["GET /me"]);
    expect(sondeo.status).toBe(200);
    expect(await sondeo.json()).toBeNull();
  });

  it("un token REVOCADO recibe la misma respuesta que uno desconocido", async () => {
    const { c, token, id } = await crearToken();
    expect((await llamar("instagram", con(token))).status).toBe(503);
    await c.pedir("DELETE /gateway-tokens/:id", undefined, { params: { id } });
    const revocado = await llamar("instagram", con(token));
    const desconocido = await llamar("instagram", con(generarToken()));
    expect(revocado.status).toBe(401);
    const a = await revocado.json();
    const b = await desconocido.json();
    expect({ ...a, request_id: "-" }).toEqual({ ...b, request_id: "-" });
  });
});

describe("con un token válido", () => {
  it("el token abre la puerta: la petición llega hasta el traductor (aquí el servidor no tiene dirección MCP: 503; GET y DELETE: 405)", async () => {
    const { token } = await crearToken();
    for (const metodo of ["POST", "GET", "DELETE"]) {
      const r = await llamar("instagram", con(token), metodo);
      expect([r.status, (await r.json()).code], metodo).toEqual(
        metodo === "POST" ? [503, "server_not_configured"] : [405, "method_not_allowed"],
      );
    }
  });

  it("las respuestas nunca se guardan en caché y nunca contienen el token", async () => {
    const { token } = await crearToken();
    for (const cab of [con(token), {}]) {
      const r = await llamar("instagram", cab);
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(r.headers.get("x-content-type-options")).toBe("nosniff");
      expect(JSON.stringify(await r.json())).not.toContain(token);
    }
  });

  it("alcance: solo los servidores del token; los demás dan 403 token_scope", async () => {
    await registrar(idTitular, "Otro servidor", "otro");
    const { token } = await crearToken(["Instagram RecuperaFit"]);
    expect((await llamar("instagram", con(token))).status).toBe(503);
    const fuera = await llamar("otro", con(token));
    expect([fuera.status, (await fuera.json()).code]).toEqual([403, "token_scope"]);
  });

  it("un token «todos» alcanza también a los servidores creados después", async () => {
    const { token } = await crearToken("all");
    await registrar(idTitular, "Nuevo", "nuevo");
    expect((await llamar("nuevo", con(token))).status).toBe(503);
  });

  it("el slug se busca entre los servidores de LA PERSONA del token: otro slug, ajeno o raro → 404", async () => {
    await bd
      .insert(user)
      .values({ id: "otra", name: "Otra", email: "otra@ejemplo.com", rol: "user" });
    await registrar("otra", "Servidor ajeno", "ajeno");
    const { token } = await crearToken();
    for (const slug of ["ajeno", "no-existe", "INSTAGRAM", "..", "a b", "x".repeat(60)]) {
      const r = await llamar(slug, con(token));
      expect([r.status, (await r.json()).code], slug).toEqual([404, "not_found"]);
    }
  });
});

describe("último uso", () => {
  it("se anota al usar el token y, como mucho, una vez por minuto", async () => {
    const { token, id } = await crearToken();
    const leer = async () =>
      (await bd.select().from(tokensGateway).where(eq(tokensGateway.id, id)))[0].ultimoUso;
    expect(await leer()).toBeNull();

    const req = () =>
      new Request(`${ORIGEN}/mcp/instagram`, { method: "POST", headers: con(token) });
    const t0 = Date.now();
    await autenticarGateway(req(), srv, "instagram", () => t0);
    const primero = await leer();
    expect(primero?.getTime()).toBe(t0);

    await autenticarGateway(req(), srv, "instagram", () => t0 + 30_000); // < 1 min: no escribe
    expect((await leer())?.getTime()).toBe(t0);

    await autenticarGateway(req(), srv, "instagram", () => t0 + REFRESCO_ULTIMO_USO_MS + 1_000);
    expect((await leer())?.getTime()).toBe(t0 + REFRESCO_ULTIMO_USO_MS + 1_000);
  });

  it("un token inválido o sin alcance NO actualiza nada", async () => {
    const { token, id } = await crearToken(["Instagram RecuperaFit"]);
    await registrar(idTitular, "Otro", "otro");
    await llamar("otro", con(token)); // 403
    await llamar("instagram", con(generarToken())); // 401
    const [fila] = await bd.select().from(tokensGateway).where(eq(tokensGateway.id, id));
    expect(fila.ultimoUso).toBeNull();
  });
});

describe("la huella no sale de la base de datos", () => {
  it("el token se busca por su SHA-256: lo guardado no sirve como credencial", async () => {
    const { token } = await crearToken();
    const [fila] = await bd.select().from(tokensGateway);
    expect(fila.huella).toBe(huellaDe(token));
    // Presentar la HUELLA como si fuera el token no abre nada.
    const r = await llamar("instagram", con(fila.huella));
    expect(r.status).toBe(401);
    // El servidor sigue intacto.
    expect((await bd.select().from(servidoresMcp)).map((s) => s.id)).toContain(idInstagram);
  });
});
