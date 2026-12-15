// @vitest-environment node
// BE-18: SUITE DE AISLAMIENTO. Una persona normal («la intrusa») intenta, por todas las vías de la API, ver o tocar lo
// que es del titular. Y una prueba recorre la TABLA ENTERA de rutas para que ninguna ruta nueva se quede sin clasificar.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { servidoresMcp, tokensGateway, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { RUTAS, type ClaveRuta } from "@/servidor/http/rutas";
import { registrarServidorCola } from "@/servidor/mcp/registro";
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
let titular: ClientePrueba;
let intrusa: ClientePrueba;
let anonimo: ClientePrueba;
let idTitular: string;
let idIntrusa: string;
let servidorDelTitular: string;
let servidorDeLaIntrusa: string;
let tokenDelTitular: string;
const CORREO_INTRUSA = "intrusa@ejemplo.com";
const CLAVE = "una-clave-larga-y-segura";
const UUID_CUALQUIERA = "00000000-0000-4000-8000-000000000000";
const buzon: MensajeCorreo[] = [];

class EnviadorCaptura implements EnviadorCorreo {
  async enviar(m: MensajeCorreo) {
    buzon.push(m);
    return { entregado: true };
  }
}

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  buzon.length = 0;
  srv.correo = new EnviadorCaptura();
  mcp = new McpFalso();
  await mcp.iniciar();
  idTitular = (await bd.select().from(user))[0]!.id;
  ({ id: servidorDelTitular } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idTitular,
    nombre: "Instagram del titular",
    slug: "instagram",
    urlAdmin: mcp.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
  }));
  titular = new ClientePrueba(srv);
  await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  anonimo = new ClientePrueba(srv);

  // La intrusa se registra con una invitación del titular, como cualquier persona real.
  const inv = await titular.pedir("POST /admin/invitations", {
    email: CORREO_INTRUSA,
    note: "",
    days: 7,
    role: "user",
    permissions: [],
    role_expires_on: null,
  });
  const mail = buzon.find((x) => x.para === CORREO_INTRUSA && x.tipo === "invitation")!;
  const enlace = /https?:\/\/\S+/.exec(mail.texto)![0];
  expect(
    (
      await anonimo.pedir("POST /auth/register", {
        invitation_token: new URL(enlace).searchParams.get("i"),
        invitation_code: inv.cuerpo.code,
        email: CORREO_INTRUSA,
        password: CLAVE,
        birth_date: "1990-01-01",
        age_declaration: true,
        terms_accepted: true,
        full_name: "Persona de Prueba",
        identity_declaration: true,
      })
    ).status,
  ).toBe(201);
  intrusa = new ClientePrueba(srv);
  await intrusa.pedir("POST /auth/login", { email: CORREO_INTRUSA, password: CLAVE });
  idIntrusa = (await bd.select().from(user).where(eq(user.email, CORREO_INTRUSA)))[0]!.id;
  ({ id: servidorDeLaIntrusa } = await registrarServidorCola(bd, srv.boveda, {
    propietario: idIntrusa,
    nombre: "Servidor de la intrusa",
    slug: "mio",
    urlAdmin: mcp.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
  }));

  // Un token de gateway del titular (por la API, que es como nace de verdad).
  const t = await titular.pedir("POST /gateway-tokens", {
    name: "token del titular",
    scope: "all",
  });
  expect(t.status).toBe(201);
  tokenDelTitular = t.cuerpo.record.id;
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

/** Clasificación de TODAS las rutas: así una ruta nueva obliga a decidir quién puede usarla. */
const PUBLICAS: ClaveRuta[] = [
  "GET /csrf",
  "POST /auth/login",
  "POST /auth/login/2fa",
  "POST /auth/logout", // idempotente: sin sesión responde 204 sin hacer nada
  "POST /auth/invitation/validate",
  "POST /auth/register",
  "POST /auth/verify-email",
  "POST /auth/password/forgot",
  "POST /auth/password/reset",
  "POST /auth/email-change/confirm",
  "POST /auth/email-change/revert",
  "POST /auth/recovery-email/confirm",
  "POST /internal/forms",
  // Acceso con proveedores (BE-15): quien entra aún no tiene sesión; cada ruta comprueba su propia cookie firmada.
  "GET /auth/social/providers",
  "POST /auth/social/start", // «vincular» exige sesión dentro del manejador; entrar y registrarse no
  "GET /auth/social/callback/:proveedor",
  "GET /auth/social/identity",
];
const esAdmin = (k: string) => k.split(" ")[1]!.startsWith("/admin/");
const conServidor = (k: string) => k.includes(":sid");
/** Rutas con la forma `/servers/:sid/...` que dependen de que el servidor sea de quien llama. */
const rutasDeServidor = (Object.keys(RUTAS) as ClaveRuta[]).filter(
  (k) => conServidor(k) && !k.includes("/admin/"),
);

function parametros(clave: string, sid: string): Record<string, string> {
  const p: Record<string, string> = {};
  for (const m of clave.matchAll(/:(\w+)/g)) p[m[1]!] = m[1] === "sid" ? sid : UUID_CUALQUIERA;
  return p;
}
const cuerpoPara = (k: string) =>
  k.startsWith("GET ") || k.startsWith("DELETE ") ? undefined : {};

describe("tabla de rutas: nada queda sin clasificar", () => {
  it("sin sesión, TODA ruta no pública responde 401", async () => {
    const fallos: string[] = [];
    for (const clave of Object.keys(RUTAS) as ClaveRuta[]) {
      if (PUBLICAS.includes(clave) || clave === "GET /events") continue;
      const r = await anonimo.pedir(clave, cuerpoPara(clave), {
        params: parametros(clave, servidorDelTitular),
        version: 1,
      });
      if (r.status !== 401) fallos.push(`${clave} → ${r.status}`);
    }
    expect(fallos).toEqual([]);
  });

  it("las rutas públicas listadas existen en la tabla (la lista no se queda obsoleta)", () => {
    for (const p of PUBLICAS) expect(Object.keys(RUTAS)).toContain(p);
  });
});

describe("una persona normal NO es administradora", () => {
  it("toda ruta /admin/ le da 403 (sin leer ni cambiar nada)", async () => {
    const fallos: string[] = [];
    for (const clave of Object.keys(RUTAS) as ClaveRuta[]) {
      if (!esAdmin(clave)) continue;
      const r = await intrusa.pedir(clave, cuerpoPara(clave), {
        params: parametros(clave, servidorDelTitular),
        version: 1,
      });
      if (r.status !== 403) fallos.push(`${clave} → ${r.status}`);
    }
    expect(fallos).toEqual([]);
  });
});

describe("los servidores del titular son invisibles para la intrusa", () => {
  it("toda ruta /servers/:sid/… con el servidor del titular responde 404 (misma respuesta que si no existiera)", async () => {
    const fallos: string[] = [];
    for (const clave of rutasDeServidor) {
      const r = await intrusa.pedir(clave, cuerpoPara(clave), {
        params: parametros(clave, servidorDelTitular),
        version: 1,
      });
      const inexistente = await intrusa.pedir(clave, cuerpoPara(clave), {
        params: parametros(clave, UUID_CUALQUIERA),
        version: 1,
      });
      // Algunas acciones sensibles piden antes una verificación reciente (403): vale mientras
      // la respuesta sea IDÉNTICA para «ajeno» y «no existe» (nada que enumerar).
      const sinId = (c: unknown) => JSON.stringify({ ...(c as object), request_id: undefined });
      if (![403, 404].includes(r.status) || r.status !== inexistente.status)
        fallos.push(`${clave} → ${r.status}/${inexistente.status}`);
      else if (sinId(r.cuerpo) !== sinId(inexistente.cuerpo))
        fallos.push(`${clave} distingue «ajeno» de «no existe»`);
    }
    expect(fallos).toEqual([]);
  });

  it("las listas de la intrusa solo traen lo suyo", async () => {
    const lista = await intrusa.pedir("GET /servers");
    expect(lista.status).toBe(200);
    expect(lista.cuerpo.items.map((s: { id: string }) => s.id)).toEqual([servidorDeLaIntrusa]);
    expect(JSON.stringify(lista.cuerpo)).not.toContain("Instagram del titular");
    const tokens = await intrusa.pedir("GET /gateway-tokens");
    expect(tokens.cuerpo.items ?? tokens.cuerpo).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ id: tokenDelTitular })]),
    );
    expect(JSON.stringify(tokens.cuerpo)).not.toContain(tokenDelTitular);
    const declaraciones = await intrusa.pedir("GET /trust-declarations");
    expect(JSON.stringify(declaraciones.cuerpo)).not.toContain(servidorDelTitular);
  });

  it("la intrusa no puede borrar ni leer el servidor del titular y este sigue intacto", async () => {
    await intrusa.pedir("DELETE /servers/:sid", undefined, { params: { sid: servidorDelTitular } });
    await intrusa.pedir(
      "PATCH /servers/:sid",
      { name: "robado" },
      { params: { sid: servidorDelTitular }, version: 1 },
    );
    await intrusa.pedir(
      "PUT /servers/:sid/credentials",
      { admin_token: "x".repeat(40) },
      { params: { sid: servidorDelTitular } },
    );
    const [f] = await bd
      .select()
      .from(servidoresMcp)
      .where(eq(servidoresMcp.id, servidorDelTitular));
    expect(f?.nombre).toBe("Instagram del titular");
    expect(f?.propietario).toBe(idTitular);
  });

  it("el titular tampoco puede usar el servidor de la intrusa (el aislamiento vale en los dos sentidos)", async () => {
    const r = await titular.pedir("GET /servers/:sid", undefined, {
      params: { sid: servidorDeLaIntrusa },
    });
    expect(r.status).toBe(404);
  });
});

describe("los tokens de gateway son de quien los creó", () => {
  it("la intrusa no puede revocar el token del titular (404) y sigue vigente", async () => {
    const r = await intrusa.pedir("DELETE /gateway-tokens/:id", undefined, {
      params: { id: tokenDelTitular },
    });
    expect(r.status).toBe(404);
    const [t] = await bd.select().from(tokensGateway).where(eq(tokensGateway.id, tokenDelTitular));
    expect(t?.revocadoEn ?? null).toBeNull();
  });
});

describe("lo personal es solo de cada cuenta", () => {
  it("/me y los avisos de la intrusa no contienen nada del titular", async () => {
    const yo = await intrusa.pedir("GET /me");
    expect(JSON.stringify(yo.cuerpo)).not.toContain(CORREO_TITULAR);
    const avisos = await intrusa.pedir("GET /notices");
    expect(JSON.stringify(avisos.cuerpo)).not.toContain(CORREO_TITULAR);
  });

  it("cerrar una sesión AJENA por id da 404 y no la cierra", async () => {
    const sesionesDelTitular = (await titular.pedir("GET /me")).cuerpo.sessions as { id: string }[];
    const r = await intrusa.pedir("DELETE /me/sessions/:id", undefined, {
      params: { id: sesionesDelTitular[0]!.id },
    });
    expect(r.status).toBe(404);
    expect((await titular.pedir("GET /me")).status).toBe(200);
  });
});

describe("revisión de abuso: tamaño de los cuerpos", () => {
  it("un cuerpo JSON mayor que el tope se rechaza con 413, sin llegar a validarse", async () => {
    const r = await titular.pedir("POST /gateway-tokens", {
      name: "x".repeat(300 * 1024),
      scope: "all",
    });
    expect([r.status, r.cuerpo.code]).toEqual([413, "payload_too_large"]);
  });

  it("un cuerpo normal sigue pasando por la validación (422 si es inválido, no 413)", async () => {
    const r = await titular.pedir("POST /gateway-tokens", { name: "", scope: "all" });
    expect(r.status).toBe(422);
  });
});
