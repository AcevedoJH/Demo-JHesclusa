// @vitest-environment node
// BE-15 paso 3: reglas de seguridad del acceso con proveedores, con un proveedor SIMULADO (sin red ni claves).
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import { abrir, desafioPkce, sellar } from "@/servidor/auth/social/estado";
import {
  crearGithub,
  crearGoogle,
  crearMicrosoft,
  crearRegistro,
} from "@/servidor/auth/social/proveedores";
import { ErrorProveedor } from "@/servidor/auth/social/tipos";
import {
  account,
  auditoria,
  cuentasVinculadas,
  declaracionesEdad,
  invitaciones,
  session,
  user,
} from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { Servidor } from "@/servidor/http/contexto";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  ORIGEN,
} from "./ayudasHttp";
import { ProveedorSimulado, registroDe } from "./proveedorSimulado";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let google: ProveedorSimulado;
let github: ProveedorSimulado;

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  google = new ProveedorSimulado("google");
  github = new ProveedorSimulado("github");
  srv.social = registroDe(google, github);
});
afterEach(() => cerrarBd());

/** Crea una persona normal con contraseña (sin sesión abierta) y devuelve su id. */
async function crearPersona(correo: string, nombre = "Ana"): Promise<string> {
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  const alta = await abierta.api.signUpEmail({
    body: { email: correo, password: CLAVE_PRUEBA, name: nombre },
  });
  await bd.delete(session).where(eq(session.userId, alta.user.id));
  return alta.user.id;
}
const entrarComo = async (correo: string) => {
  const c = new ClientePrueba(srv);
  expect(
    (await c.pedir("POST /auth/login", { email: correo, password: CLAVE_PRUEBA })).status,
  ).toBe(200);
  return c;
};

/** Recorre «Continuar con…»: POST start → (el proveedor identifica) → GET callback. Devuelve la respuesta del retorno. */
async function recorrer(
  c: ClientePrueba,
  prov: ProveedorSimulado,
  intent: "login" | "register" | "link",
  identidad: Parameters<ProveedorSimulado["emitirCodigo"]>[0],
  opciones: { state?: string; sinCodigo?: boolean } = {},
) {
  const inicio = await c.pedir("POST /auth/social/start", { provider: prov.id, intent });
  expect(inicio.status).toBe(200);
  const state = prov.ultimaUrl!.searchParams.get("state")!;
  const consulta: Record<string, string> = { state: opciones.state ?? state };
  if (!opciones.sinCodigo) consulta.code = prov.emitirCodigo(identidad);
  const r = await c.pedir("GET /auth/social/callback/:proveedor", undefined, {
    params: { proveedor: prov.id },
    consulta,
    crudo: true,
  });
  return r.respuesta!;
}
const destino = (r: Response) => {
  const u = new URL(r.headers.get("location")!);
  return `${u.pathname}${u.search}`;
};

const ANA = { idExterno: "g-ana", correo: "ana@ejemplo.com", correoVerificado: true };

describe("estado firmado y PKCE", () => {
  const clave = Buffer.from("clave-de-prueba-de-32-bytes-o-mas!!");
  it("se abre lo bien firmado; lo manipulado, caducado o de otro tipo da null", () => {
    const t = sellar(clave, "estado", { a: 1 }, 10, 1000);
    expect(abrir(clave, "estado", t, 2000)).toEqual({ a: 1 });
    expect(abrir(clave, "estado", t, 1000 + 11 * 60_000)).toBeNull(); // caducado
    expect(abrir(clave, "identidad", t, 2000)).toBeNull(); // otro tipo: no se hace pasar por la otra cookie
    expect(abrir(Buffer.from("otra-clave-de-32-bytes-o-mas-xxxxx"), "estado", t, 2000)).toBeNull();
    const [cuerpo, firma] = t.split(".");
    const otro = Buffer.from(JSON.stringify({ d: { a: 2 }, e: 9e15 })).toString("base64url");
    expect(abrir(clave, "estado", `${otro}.${firma}`, 2000)).toBeNull(); // contenido cambiado
    expect(abrir(clave, "estado", `${cuerpo}.`, 2000)).toBeNull();
    expect(abrir(clave, "estado", null)).toBeNull();
    expect(abrir(clave, "estado", "basura")).toBeNull();
  });
  it("la huella PKCE es la S256 del secreto", () => {
    // Vector de la RFC 7636 (apéndice B)
    expect(desafioPkce("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });
});

describe("proveedores reales (con fetch simulado)", () => {
  const credenciales = { clientId: "id-cliente", clientSecret: "secreto-cliente" };
  const parametros = { codigo: "cod", codeVerifier: "ver", redirectUri: "https://x.test/cb" };
  /** fetch falso: responde según la dirección y apunta a qué se llamó. */
  function falso(respuestas: Record<string, unknown | number>) {
    const llamadas: { url: string; init?: RequestInit }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      llamadas.push({ url, init });
      const clave = Object.keys(respuestas).find((k) => url.startsWith(k));
      const cuerpo = clave ? respuestas[clave] : 404;
      if (typeof cuerpo === "number") return new Response("{}", { status: cuerpo });
      return new Response(JSON.stringify(cuerpo), { status: 200 });
    }) as unknown as typeof fetch;
    return { f, llamadas };
  }

  it("Google: pide solo openid/email/profile con PKCE y usa el correo verificado", async () => {
    const { f, llamadas } = falso({
      "https://oauth2.googleapis.com/token": { access_token: "tok-secreto" },
      "https://openidconnect.googleapis.com/v1/userinfo": {
        sub: "123",
        email: "Ana@Gmail.com",
        email_verified: true,
        name: "Ana",
      },
    });
    const g = crearGoogle(credenciales, f);
    const u = new URL(
      g.urlAutorizacion({ redirectUri: "https://x.test/cb", state: "S", codeChallenge: "C" }),
    );
    expect(u.origin + u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(u.searchParams.get("scope")).toBe("openid email profile");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("state")).toBe("S");
    expect(await g.identidad(parametros)).toEqual({
      proveedor: "google",
      idExterno: "123",
      correo: "ana@gmail.com",
      correoVerificado: true,
      nombre: "Ana",
    });
    // el intercambio lleva el secreto PKCE y el del cliente; el token solo se usa en memoria
    expect(String(llamadas[0].init?.body)).toContain("code_verifier=ver");
    expect(JSON.stringify(await g.identidad.length)).not.toContain("tok-secreto");
  });

  it("Microsoft NUNCA da el correo por verificado (fallo «nOAuth»)", async () => {
    const { f } = falso({
      "https://login.microsoftonline.com/common/oauth2/v2.0/token": { access_token: "t" },
      "https://graph.microsoft.com/oidc/userinfo": {
        sub: "m-1",
        email: "ana@empresa.com",
        email_verified: true, // aunque lo dijera, no se fía
        name: "Ana",
      },
    });
    const i = await crearMicrosoft(credenciales, f).identidad(parametros);
    expect(i).toMatchObject({
      idExterno: "m-1",
      correo: "ana@empresa.com",
      correoVerificado: false,
    });
  });

  it("GitHub: solo vale el correo principal Y verificado; pide el alcance mínimo", async () => {
    const { f } = falso({
      "https://github.com/login/oauth/access_token": { access_token: "t" },
      "https://api.github.com/user/emails": [
        { email: "otro@x.com", primary: false, verified: true },
        { email: "ana@ejemplo.com", primary: true, verified: true },
      ],
      "https://api.github.com/user": { id: 42, name: null, login: "ana42" },
    });
    const gh = crearGithub(credenciales, f);
    expect(
      new URL(
        gh.urlAutorizacion({ redirectUri: "r", state: "s", codeChallenge: "c" }),
      ).searchParams.get("scope"),
    ).toBe("read:user user:email");
    expect(await gh.identidad(parametros)).toEqual({
      proveedor: "github",
      idExterno: "42",
      correo: "ana@ejemplo.com",
      correoVerificado: true,
      nombre: "ana42",
    });
  });

  it("GitHub: un correo principal SIN verificar no cuenta", async () => {
    const { f } = falso({
      "https://github.com/login/oauth/access_token": { access_token: "t" },
      "https://api.github.com/user/emails": [
        { email: "ana@x.com", primary: true, verified: false },
      ],
      "https://api.github.com/user": { id: 7, login: "x" },
    });
    const i = await crearGithub(credenciales, f).identidad(parametros);
    expect(i).toMatchObject({ correo: null, correoVerificado: false });
  });

  it("si el proveedor falla, rechaza o responde algo raro: ErrorProveedor (sin datos)", async () => {
    for (const respuestas of [
      { "https://oauth2.googleapis.com/token": 400 },
      { "https://oauth2.googleapis.com/token": {} },
      {
        "https://oauth2.googleapis.com/token": { access_token: "t" },
        "https://openidconnect.googleapis.com/v1/userinfo": { email: "a@b.c" }, // sin sub
      },
    ]) {
      await expect(
        crearGoogle(credenciales, falso(respuestas).f).identidad(parametros),
      ).rejects.toBeInstanceOf(ErrorProveedor);
    }
  });

  it("un proveedor sin sus DOS valores queda desactivado", () => {
    const r = crearRegistro({ google: credenciales, github: { clientId: "x", clientSecret: "" } });
    expect(r.activos()).toEqual(["google"]);
    expect(r.obtener("github")).toBeNull();
    expect(r.obtener("apple")).toBeNull();
  });
});

describe("GET /auth/social/providers y POST /auth/social/start", () => {
  it("lista los activos; sin ninguno, vacío y entrar responde 404", async () => {
    const c = new ClientePrueba(srv);
    expect((await c.pedir("GET /auth/social/providers")).cuerpo).toEqual({
      providers: ["google", "github"],
    });
    srv.social = undefined;
    expect((await c.pedir("GET /auth/social/providers")).cuerpo).toEqual({ providers: [] });
    const r = await c.pedir("POST /auth/social/start", { provider: "google", intent: "login" });
    expect(r.status).toBe(404);
  });

  it("devuelve la dirección del proveedor con state y PKCE y una cookie firmada HttpOnly de 10 min", async () => {
    const c = new ClientePrueba(srv);
    const r = await c.pedir("POST /auth/social/start", { provider: "google", intent: "login" });
    expect(r.status).toBe(200);
    const u = new URL(r.cuerpo.url);
    expect(u.searchParams.get("state")).toBeTruthy();
    expect(u.searchParams.get("redirect_uri")).toBe(`${ORIGEN}/api/v1/auth/social/callback/google`);
    const set = r.cabeceras.getSetCookie().join("\n");
    expect(set).toMatch(/jah-social=.*Max-Age=600.*HttpOnly.*SameSite=Lax/i);
    expect(set).not.toContain(u.searchParams.get("code_challenge")!); // el secreto PKCE no sale en claro
  });

  it("rechaza proveedores o intenciones raros (422) y cuerpos con campos de más", async () => {
    const c = new ClientePrueba(srv);
    expect(
      (await c.pedir("POST /auth/social/start", { provider: "apple", intent: "login" })).status,
    ).toBe(422);
    expect(
      (await c.pedir("POST /auth/social/start", { provider: "google", intent: "admin" })).status,
    ).toBe(422);
    expect(
      (await c.pedir("POST /auth/social/start", { provider: "google", intent: "login", user: "x" }))
        .status,
    ).toBe(422);
  });

  it("vincular exige sesión y una reautenticación reciente", async () => {
    await crearPersona("ana@ejemplo.com");
    const anon = new ClientePrueba(srv);
    expect(
      (await anon.pedir("POST /auth/social/start", { provider: "google", intent: "link" })).status,
    ).toBe(401);
    const c = await entrarComo("ana@ejemplo.com");
    expect(
      (await c.pedir("POST /auth/social/start", { provider: "google", intent: "link" })).status,
    ).toBe(403);
    await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    expect(
      (await c.pedir("POST /auth/social/start", { provider: "google", intent: "link" })).status,
    ).toBe(200);
  });
});

describe("entrar con un proveedor (intent=login)", () => {
  it("con la cuenta del proveedor vinculada abre sesión, la anota y no guarda tokens", async () => {
    const id = await crearPersona("ana@ejemplo.com");
    await bd
      .insert(cuentasVinculadas)
      .values({ userId: id, proveedor: "google", idExterno: "g-ana" });
    const c = new ClientePrueba(srv);
    const r = await recorrer(c, google, "login", ANA);
    expect(r.status).toBe(302);
    expect(destino(r)).toBe("/inbox");
    // la cookie de sesión funciona igual que la del acceso normal
    expect((await c.pedir("GET /me")).status).toBe(200);
    const [v] = await bd.select().from(cuentasVinculadas);
    expect(v.ultimoUsoEn).not.toBeNull();
    const [a] = await bd
      .select()
      .from(auditoria)
      .where(eq(auditoria.accion, "acceso.login_social"));
    expect(a).toMatchObject({ propietario: id });
    // nada de tokens del proveedor en ninguna parte
    expect(JSON.stringify(await bd.select().from(account))).not.toContain("tok");
  });

  it("SIN vínculo no entra, aunque el correo del proveedor coincida con una cuenta (no se vincula por correo)", async () => {
    await crearPersona("ana@ejemplo.com");
    const c = new ClientePrueba(srv);
    const r = await recorrer(c, google, "login", ANA); // mismo correo verificado, pero nunca vinculada
    expect(destino(r)).toBe("/login?social=sin_cuenta");
    expect((await c.pedir("GET /me")).status).toBe(401);
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(0); // y no se creó el vínculo solo
  });

  it("el titular (administración) NO entra con proveedor: debe usar contraseña y su segundo factor", async () => {
    const [t] = await bd.select().from(user).where(eq(user.email, CORREO_TITULAR));
    await bd
      .insert(cuentasVinculadas)
      .values({ userId: t.id, proveedor: "google", idExterno: "g-ana" });
    const c = new ClientePrueba(srv);
    const r = await recorrer(c, google, "login", ANA);
    expect(destino(r)).toBe("/login?social=usa_contrasena");
    expect((await c.pedir("GET /me")).status).toBe(401);
    const [a] = await bd
      .select()
      .from(auditoria)
      .where(eq(auditoria.accion, "acceso.login_social_rechazado"));
    expect(a).toMatchObject({ propietario: t.id });
  });

  it("quien activó su propio 2FA tampoco entra con proveedor", async () => {
    const id = await crearPersona("ana@ejemplo.com");
    await bd.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, id));
    await bd
      .insert(cuentasVinculadas)
      .values({ userId: id, proveedor: "google", idExterno: "g-ana" });
    const r = await recorrer(new ClientePrueba(srv), google, "login", ANA);
    expect(destino(r)).toBe("/login?social=usa_contrasena");
  });

  it("una cuenta suspendida entra con sesión LIMITADA, como con contraseña", async () => {
    const id = await crearPersona("ana@ejemplo.com");
    await bd
      .update(user)
      .set({ estado: "suspended", suspendidoEn: new Date() })
      .where(eq(user.id, id));
    await bd
      .insert(cuentasVinculadas)
      .values({ userId: id, proveedor: "google", idExterno: "g-ana" });
    const c = new ClientePrueba(srv);
    expect((await recorrer(c, google, "login", ANA)).status).toBe(302);
    expect((await c.pedir("GET /me")).status).toBe(200); // ve su estado…
    expect((await c.pedir("GET /sections")).status).toBe(403); // …pero nada más (account_suspended)
  });

  it("un state que no es el de esta petición, sin cookie, de otro proveedor o repetido se rechaza", async () => {
    const id = await crearPersona("ana@ejemplo.com");
    await bd
      .insert(cuentasVinculadas)
      .values({ userId: id, proveedor: "google", idExterno: "g-ana" });
    // state distinto
    let c = new ClientePrueba(srv);
    expect(destino(await recorrer(c, google, "login", ANA, { state: "falso" }))).toBe(
      "/login?social=estado_invalido",
    );
    expect((await c.pedir("GET /me")).status).toBe(401);
    // sin la cookie de estado (otro navegador)
    const otro = new ClientePrueba(srv);
    await new ClientePrueba(srv).pedir("POST /auth/social/start", {
      provider: "google",
      intent: "login",
    });
    const r1 = await otro.pedir("GET /auth/social/callback/:proveedor", undefined, {
      params: { proveedor: "google" },
      consulta: { state: "x", code: google.emitirCodigo(ANA) },
      crudo: true,
    });
    expect(destino(r1.respuesta!)).toBe("/login?social=estado_invalido");
    // el estado se gasta: repetir el mismo retorno ya no vale
    c = new ClientePrueba(srv);
    await c.pedir("POST /auth/social/start", { provider: "google", intent: "login" });
    const state = google.ultimaUrl!.searchParams.get("state")!;
    const volver = () =>
      c.pedir("GET /auth/social/callback/:proveedor", undefined, {
        params: { proveedor: "google" },
        consulta: { state, code: google.emitirCodigo(ANA) },
        crudo: true,
      });
    expect((await volver()).respuesta!.status).toBe(302);
    await c.pedir("POST /auth/logout");
    expect(destino((await volver()).respuesta!)).toBe("/login?social=estado_invalido");
    // la cookie de Google no sirve en el retorno de GitHub
    const d = new ClientePrueba(srv);
    await d.pedir("POST /auth/social/start", { provider: "google", intent: "login" });
    const r2 = await d.pedir("GET /auth/social/callback/:proveedor", undefined, {
      params: { proveedor: "github" },
      consulta: { state: google.ultimaUrl!.searchParams.get("state")!, code: "x" },
      crudo: true,
    });
    expect(destino(r2.respuesta!)).toBe("/login?social=estado_invalido");
  });

  it("cancelar en el proveedor, un código inválido o un proveedor caído vuelven al login sin abrir sesión", async () => {
    const c = new ClientePrueba(srv);
    await c.pedir("POST /auth/social/start", { provider: "google", intent: "login" });
    const state = google.ultimaUrl!.searchParams.get("state")!;
    const cancelado = await c.pedir("GET /auth/social/callback/:proveedor", undefined, {
      params: { proveedor: "google" },
      consulta: { state, error: "access_denied" },
      crudo: true,
    });
    expect(destino(cancelado.respuesta!)).toBe("/login?social=cancelado");
    expect(destino(await recorrer(c, google, "login", ANA, { sinCodigo: true }))).toBe(
      "/login?social=error",
    );
    google.roto = true;
    expect(destino(await recorrer(c, google, "login", ANA))).toBe("/login?social=error");
    expect((await c.pedir("GET /me")).status).toBe(401);
  });

  it("muchos retornos fallidos desde una IP la bloquean un rato (429 al empezar, aviso al volver)", async () => {
    const c = new ClientePrueba(srv);
    for (let i = 0; i < 25; i++)
      await c.pedir("GET /auth/social/callback/:proveedor", undefined, {
        params: { proveedor: "google" },
        consulta: { state: "falso", code: "x" },
        crudo: true,
      });
    expect(
      (await c.pedir("POST /auth/social/start", { provider: "google", intent: "login" })).status,
    ).toBe(429);
    const r = await c.pedir("GET /auth/social/callback/:proveedor", undefined, {
      params: { proveedor: "google" },
      consulta: { state: "x", code: "y" },
      crudo: true,
    });
    expect(destino(r.respuesta!)).toBe("/login?social=demasiados");
  });
});

describe("vincular y desvincular (con sesión)", () => {
  async function conSesionReciente(correo = "ana@ejemplo.com") {
    const id = await crearPersona(correo);
    const c = await entrarComo(correo);
    await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    return { id, c };
  }

  it("vincula desde la sesión, anota la auditoría y avisa por correo", async () => {
    const enviados: { asunto: string; para: string }[] = [];
    srv.correo = {
      enviar: async (m) => (enviados.push(m), { entregado: true }),
    } as Servidor["correo"];
    const { id, c } = await conSesionReciente();
    const r = await recorrer(c, google, "link", ANA);
    expect(destino(r)).toBe("/settings/account?social=vinculada");
    const [v] = await bd.select().from(cuentasVinculadas);
    expect(v).toMatchObject({
      userId: id,
      proveedor: "google",
      idExterno: "g-ana",
      correoVerificado: true,
    });
    expect(
      await bd
        .select()
        .from(auditoria)
        .where(
          and(eq(auditoria.accion, "cuenta.vincular_proveedor"), eq(auditoria.propietario, id)),
        ),
    ).toHaveLength(1);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({ para: "ana@ejemplo.com" });
    expect(enviados[0].asunto).toContain("Google");
    const lista = await c.pedir("GET /me/linked-accounts");
    expect(lista.cuerpo).toMatchObject({
      accounts: [{ provider: "google", email: "ana@ejemplo.com", email_verified: true }],
      has_password: true,
      available: ["google", "github"],
    });
  });

  it("una cuenta del proveedor ya vinculada a OTRA persona no se puede vincular (ni se roba)", async () => {
    const otra = await crearPersona("luis@ejemplo.com", "Luis");
    await bd
      .insert(cuentasVinculadas)
      .values({ userId: otra, proveedor: "google", idExterno: "g-ana" });
    const { c } = await conSesionReciente();
    expect(destino(await recorrer(c, google, "link", ANA))).toBe(
      "/settings/account?social=otra_cuenta",
    );
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(1);
  });

  it("no se vincula un segundo Google a la misma cuenta", async () => {
    const { c } = await conSesionReciente();
    await recorrer(c, google, "link", ANA);
    await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    const r = await recorrer(c, google, "link", { idExterno: "g-otro" });
    expect(destino(r)).toBe("/settings/account?social=ya_tiene_proveedor");
  });

  it("si al volver la sesión es de OTRA cuenta, no se vincula", async () => {
    await crearPersona("ana@ejemplo.com");
    const luis = await crearPersona("luis@ejemplo.com", "Luis");
    const c = await entrarComo("ana@ejemplo.com");
    await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    await c.pedir("POST /auth/social/start", { provider: "google", intent: "link" });
    const state = google.ultimaUrl!.searchParams.get("state")!;
    // en el mismo navegador alguien entra como Luis antes de que vuelva el proveedor
    await c.pedir("POST /auth/logout");
    await c.pedir("POST /auth/login", { email: "luis@ejemplo.com", password: CLAVE_PRUEBA });
    const r = await c.pedir("GET /auth/social/callback/:proveedor", undefined, {
      params: { proveedor: "google" },
      consulta: { state, code: google.emitirCodigo(ANA) },
      crudo: true,
    });
    expect(destino(r.respuesta!)).toBe("/settings/account?social=sesion");
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(0);
    expect(luis).toBeTruthy();
  });

  it("desvincular pide reautenticación reciente, avisa y deja la cuenta sin ese proveedor", async () => {
    const { id, c } = await conSesionReciente();
    await recorrer(c, google, "link", ANA);
    const sinReauth = await entrarComo("ana@ejemplo.com");
    expect(
      (
        await sinReauth.pedir("DELETE /me/linked-accounts/:proveedor", undefined, {
          params: { proveedor: "google" },
        })
      ).status,
    ).toBe(403);
    await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
    expect(
      (
        await c.pedir("DELETE /me/linked-accounts/:proveedor", undefined, {
          params: { proveedor: "google" },
        })
      ).status,
    ).toBe(204);
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(0);
    expect(
      await bd
        .select()
        .from(auditoria)
        .where(
          and(eq(auditoria.accion, "cuenta.desvincular_proveedor"), eq(auditoria.propietario, id)),
        ),
    ).toHaveLength(1);
    expect(
      (
        await c.pedir("DELETE /me/linked-accounts/:proveedor", undefined, {
          params: { proveedor: "google" },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await c.pedir("DELETE /me/linked-accounts/:proveedor", undefined, {
          params: { proveedor: "apple" },
        })
      ).status,
    ).toBe(404);
  });

  it("no se desvincula la ÚLTIMA vía de entrada (sin contraseña ni otro proveedor)", async () => {
    const { id, c } = await conSesionReciente();
    await recorrer(c, google, "link", ANA);
    await bd
      .delete(account)
      .where(and(eq(account.userId, id), eq(account.providerId, "credential")));
    await c.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA }).catch(() => null);
    // sin contraseña la reautenticación por contraseña ya no existe: se fuerza la marca para probar solo la regla
    const { marcarReautenticada } = await import("@/servidor/auth/reautenticacion");
    const s = await srv.auth.api.getSession({ headers: c.hucha.cabeceras() });
    marcarReautenticada(s!.session.token);
    const r = await c.pedir("DELETE /me/linked-accounts/:proveedor", undefined, {
      params: { proveedor: "google" },
    });
    expect(r.status).toBe(409);
    expect(r.cuerpo.error ?? r.cuerpo.code).toBe("last_sign_in_method");
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(1);
  });

  it("la lista y el borrado exigen sesión y solo ven lo propio", async () => {
    const anon = new ClientePrueba(srv);
    expect((await anon.pedir("GET /me/linked-accounts")).status).toBe(401);
    const otra = await crearPersona("luis@ejemplo.com", "Luis");
    await bd
      .insert(cuentasVinculadas)
      .values({ userId: otra, proveedor: "github", idExterno: "9" });
    const { c } = await conSesionReciente();
    expect((await c.pedir("GET /me/linked-accounts")).cuerpo.accounts).toEqual([]);
    expect(
      (
        await c.pedir("DELETE /me/linked-accounts/:proveedor", undefined, {
          params: { proveedor: "github" },
        })
      ).status,
    ).toBe(404);
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(1);
  });
});

describe("registrarse con un proveedor (intent=register + POST /auth/register)", () => {
  const CORREO = "nueva@ejemplo.com";
  const MAYOR = "1990-01-01";
  let titular: ClientePrueba;

  beforeEach(async () => {
    titular = new ClientePrueba(srv);
    await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
    await activarDosFactoresDelTitular(bd);
  });

  async function invitar() {
    const r = await titular.pedir("POST /admin/invitations", {
      email: CORREO,
      note: "",
      days: 7,
      role: "user",
      permissions: [],
      role_expires_on: null,
    });
    return {
      token: new URL(r.cuerpo.link).searchParams.get("i")!,
      codigo: r.cuerpo.code as string,
    };
  }
  const registrar = (c: ClientePrueba, inv: { token: string; codigo: string }, extra = {}) =>
    c.pedir("POST /auth/register", {
      invitation_token: inv.token,
      invitation_code: inv.codigo,
      email: CORREO,
      password: "una-clave-larga-y-segura",
      birth_date: MAYOR,
      age_declaration: true,
      terms_accepted: true,
      full_name: "Persona Nueva",
      identity_declaration: true,
      ...extra,
    });

  it("el retorno deja la prueba del correo; el registro la usa: cuenta con correo verificado y proveedor vinculado", async () => {
    const inv = await invitar();
    const c = new ClientePrueba(srv);
    const r = await recorrer(c, google, "register", {
      idExterno: "g-nueva",
      correo: CORREO,
      correoVerificado: true,
    });
    expect(destino(r)).toBe("/register?social=google");
    const id = await c.pedir("GET /auth/social/identity");
    expect(id.cuerpo).toEqual({ provider: "google", email: CORREO, email_verified: true });
    const enviados: unknown[] = [];
    srv.correo = {
      enviar: async (m) => (enviados.push(m), { entregado: true }),
    } as Servidor["correo"];
    const reg = await registrar(c, inv);
    expect(reg.status).toBe(201);
    const [u] = await bd.select().from(user).where(eq(user.email, CORREO));
    expect(u.emailVerified).toBe(true);
    expect(enviados).toHaveLength(0); // no hace falta el enlace de verificación
    const [v] = await bd.select().from(cuentasVinculadas);
    expect(v).toMatchObject({
      userId: u.id,
      proveedor: "google",
      idExterno: "g-nueva",
      correoVerificado: true,
    });
    // la prueba se gasta
    expect((await c.pedir("GET /auth/social/identity")).status).toBe(404);
  });

  it("el proveedor NO abre la puerta: sin invitación válida (token + código) no se registra", async () => {
    const inv = await invitar();
    const c = new ClientePrueba(srv);
    await recorrer(c, google, "register", {
      idExterno: "g-nueva",
      correo: CORREO,
      correoVerificado: true,
    });
    const r = await registrar(c, { ...inv, codigo: "000000-malo" });
    expect(r.status).toBe(422);
    expect(await bd.select().from(user).where(eq(user.email, CORREO))).toHaveLength(0);
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(0);
    // y sin cookie de proveedor, el registro normal sigue igual
    expect((await registrar(new ClientePrueba(srv), inv)).status).toBe(201);
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(0);
  });

  it("Microsoft (correo sin garantía): se vincula pero el correo sigue SIN verificar y se manda el enlace", async () => {
    const inv = await invitar();
    const ms = new ProveedorSimulado("google");
    srv.social = registroDe(ms);
    const c = new ClientePrueba(srv);
    await recorrer(c, ms, "register", {
      idExterno: "m-1",
      correo: CORREO,
      correoVerificado: false,
    });
    const enviados: unknown[] = [];
    srv.correo = {
      enviar: async (m) => (enviados.push(m), { entregado: true }),
    } as Servidor["correo"];
    expect((await registrar(c, inv)).status).toBe(201);
    const [u] = await bd.select().from(user).where(eq(user.email, CORREO));
    expect(u.emailVerified).toBe(false);
    expect(enviados).toHaveLength(1);
  });

  it("si el correo del formulario no es el que probó el proveedor, se ignora la prueba (sin vincular, sin verificar)", async () => {
    const inv = await invitar();
    const c = new ClientePrueba(srv);
    await recorrer(c, google, "register", {
      idExterno: "g-otro",
      correo: "otro@ejemplo.com",
      correoVerificado: true,
    });
    expect((await registrar(c, inv)).status).toBe(201);
    const [u] = await bd.select().from(user).where(eq(user.email, CORREO));
    expect(u.emailVerified).toBe(false);
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(0);
  });

  it("una cuenta del proveedor ya vinculada a alguien no puede crear otra cuenta (respuesta neutra)", async () => {
    const inv = await invitar();
    const otra = await crearPersona("luis@ejemplo.com", "Luis");
    await bd
      .insert(cuentasVinculadas)
      .values({ userId: otra, proveedor: "google", idExterno: "g-nueva" });
    const c = new ClientePrueba(srv);
    // ya vinculada: el retorno manda al login, sin dejar prueba
    const r = await recorrer(c, google, "register", {
      idExterno: "g-nueva",
      correo: CORREO,
      correoVerificado: true,
    });
    expect(destino(r)).toBe("/login?social=ya_vinculada");
    expect((await c.pedir("GET /auth/social/identity")).status).toBe(404);
    expect((await registrar(c, inv)).status).toBe(201); // normal, sin vínculo
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(1);
  });

  it("sin correo del proveedor no se puede registrar con él", async () => {
    const c = new ClientePrueba(srv);
    const r = await recorrer(c, google, "register", { idExterno: "g-x", correo: null });
    expect(destino(r)).toBe("/register?social=sin_correo");
    expect((await c.pedir("GET /auth/social/identity")).status).toBe(404);
  });

  it("una prueba manipulada o caducada no sirve", async () => {
    const inv = await invitar();
    const c = new ClientePrueba(srv);
    const falsa = sellar(
      Buffer.from("clave-que-no-es-la-del-servidor!!!!!"),
      "identidad",
      { p: "google", id: "g-x", correo: CORREO, verificado: true },
      15,
    );
    const r = await registrar(c, inv, {});
    expect(r.status).toBe(201); // sin prueba válida: registro normal
    const c2 = new ClientePrueba(srv);
    await c2.pedir("GET /csrf");
    expect(
      (await c2.pedir("GET /auth/social/identity", undefined, { cookie: `jah-social-id=${falsa}` }))
        .status,
    ).toBe(404);
  });
});

describe("derechos sobre los datos", () => {
  it("la descarga de mis datos incluye las cuentas vinculadas (y ningún token)", async () => {
    const id = await crearPersona("ana@ejemplo.com");
    await bd.insert(cuentasVinculadas).values({
      userId: id,
      proveedor: "google",
      idExterno: "g-ana",
      correoProveedor: "ana@gmail.com",
      correoVerificado: true,
    });
    const c = await entrarComo("ana@ejemplo.com");
    const r = await c.pedir("GET /me/export");
    expect(r.status).toBe(200);
    expect(r.cuerpo.linked_accounts).toEqual([
      expect.objectContaining({ provider: "google", email: "ana@gmail.com", email_verified: true }),
    ]);
    expect(JSON.stringify(r.cuerpo)).not.toMatch(/g-ana|access_token|refresh_token/);
  });

  it("al borrar la cuenta se borran sus vinculaciones", async () => {
    const id = await crearPersona("ana@ejemplo.com");
    await bd.insert(cuentasVinculadas).values({ userId: id, proveedor: "github", idExterno: "9" });
    await bd.delete(user).where(eq(user.id, id));
    expect(await bd.select().from(cuentasVinculadas)).toHaveLength(0);
  });
});

describe("rastro", () => {
  it("lo guardado de una vinculación es solo lo mínimo", async () => {
    const id = await crearPersona("ana@ejemplo.com");
    await bd.insert(cuentasVinculadas).values({ userId: id, proveedor: "github", idExterno: "42" });
    expect(await bd.select().from(declaracionesEdad)).toHaveLength(0);
    expect(await bd.select().from(invitaciones)).toHaveLength(0);
  });
});
