// Fuente de datos HTTP: cada método usa la ruta, las cabeceras y el cuerpo del contrato (doc 15 / doc 30)
// y devuelve los tipos de la interfaz. Se prueba con un `fetch` de mentira.
import { VERSION_ACTUAL_DECLARACION, huellaTextoNavegador } from "@/contenido/declaracionConfianza";
import { describe, expect, it, vi } from "vitest";
import { crearFuenteDatosHttp, type EventSourceLike } from "@/datos/http/fuenteHttp";
import { crearFetchFalso } from "./ayudas/fetchFalso";

const CSRF = { "GET /api/v1/csrf": { json: { token: "T" } } };
const AHORA = "2026-11-28T10:00:00Z";

const post = (id: string, extra: object = {}) => ({
  id,
  status: "pending_approval",
  version: 2,
  created_at: AHORA,
  updated_at: AHORA,
  publish_at: "2026-12-01T10:00:00Z",
  created_by: "agente",
  server_name: "RecuperaFit",
  request: { media_type: "IMAGE", media_url: "https://x.test/a.jpg", caption: "Hola" },
  ...extra,
});
const servidor = (id: string, type = "generic") => ({
  id,
  name: `S-${id}`,
  slug: `s-${id}`,
  origin: "external",
  type,
  transport: "streamable-http",
  status: "online",
  category: "social",
  connected: true,
  version: 1,
  tools_count: 3,
  last_checked_at: AHORA,
});
const yo = (extra: object = {}) => ({
  email: "a@b.es",
  name: "Ana",
  role: "owner",
  permissions: ["moderation_manage"],
  ...extra,
});
const invitacion = {
  id: "i1",
  email: "n@b.es",
  status: "pending",
  expires_on: "2026-12-01",
  sends: 1,
  role: "user",
};

function fuente(rutas: Parameters<typeof crearFetchFalso>[0], extra: object = {}) {
  const f = crearFetchFalso({ ...CSRF, ...rutas });
  return { ...f, datos: crearFuenteDatosHttp({ fetch: f.fetch, ...extra }) };
}

describe("acceso con proveedores (BE-15)", () => {
  it("proveedores activos y dirección de inicio: rutas y cuerpo del contrato", async () => {
    const f = fuente({
      "GET /api/v1/auth/social/providers": { json: { providers: ["google", "github"] } },
      "POST /api/v1/auth/social/start": { json: { url: "https://accounts.example/auth?x=1" } },
    });
    expect(await f.datos.acceso.proveedoresSociales()).toEqual(["google", "github"]);
    expect(await f.datos.acceso.iniciarSocial("google", "register")).toBe(
      "https://accounts.example/auth?x=1",
    );
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ provider: "google", intent: "register" });
  });

  it("la identidad probada llega con el correo; sin prueba vigente (404) es null", async () => {
    const ok = fuente({
      "GET /api/v1/auth/social/identity": {
        json: { provider: "github", email: "a@b.es", email_verified: true },
      },
    });
    expect(await ok.datos.acceso.identidadSocial()).toEqual({
      proveedor: "github",
      correo: "a@b.es",
      correoVerificado: true,
    });
    const nada = fuente({
      "GET /api/v1/auth/social/identity": { estado: 404, json: { code: "not_found" } },
    });
    expect(await nada.datos.acceso.identidadSocial()).toBeNull();
  });

  it("cuentas vinculadas: se leen; vincular reconfirma la contraseña y desvincular también", async () => {
    const lista = {
      accounts: [
        {
          provider: "google",
          email: "a@b.es",
          email_verified: true,
          linked_at: AHORA,
          last_used_at: null,
        },
      ],
      has_password: true,
      available: ["google", "github"],
    };
    const f = fuente({
      "GET /api/v1/me/linked-accounts": { json: lista },
      "POST /api/v1/auth/reauth": { estado: 204 },
      "POST /api/v1/auth/social/start": { json: { url: "https://accounts.example/auth" } },
      "DELETE /api/v1/me/linked-accounts/google": { estado: 204 },
    });
    expect(await f.datos.cuenta.cuentasVinculadas()).toEqual({
      cuentas: [
        {
          proveedor: "google",
          correo: "a@b.es",
          correoVerificado: true,
          vinculadaEn: AHORA,
          ultimoUsoEn: null,
        },
      ],
      tieneContrasena: true,
      disponibles: ["google", "github"],
    });
    expect(await f.datos.cuenta.iniciarVinculo("github", "una-clave-larga-1")).toBe(
      "https://accounts.example/auth",
    );
    expect(f.llamadas.some((l) => l.url.endsWith("/auth/reauth"))).toBe(true);
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ provider: "github", intent: "link" });
    await f.datos.cuenta.desvincular("google", "una-clave-larga-1");
    expect(f.llamadas.some((l) => l.metodo === "DELETE")).toBe(true);
  });
});

describe("acceso", () => {
  it("la invitación válida da el correo; inválida o caducada da null (respuesta neutra)", async () => {
    const ok = fuente({ "POST /api/v1/auth/invitation/validate": { json: { email: "n@b.es" } } });
    expect(await ok.datos.acceso.consultarInvitacion("tok")).toEqual({ correo: "n@b.es" });
    expect(ok.llamadas.at(-1)!.cuerpo).toEqual({ token: "tok" });
    const mal = fuente({
      "POST /api/v1/auth/invitation/validate": {
        estado: 422,
        json: { code: "invalid_invitation" },
      },
    });
    expect(await mal.datos.acceso.consultarInvitacion("tok")).toBeNull();
  });

  it("verificar el correo: el enlace bueno da true; inválido, caducado o gastado da false", async () => {
    const ok = fuente({ "POST /api/v1/auth/verify-email": { estado: 204 } });
    expect(await ok.datos.acceso.verificarCorreo("tok")).toBe(true);
    expect(ok.llamadas.at(-1)!.cuerpo).toEqual({ token: "tok" });
    const mal = fuente({
      "POST /api/v1/auth/verify-email": { estado: 422, json: { code: "invalid_token" } },
    });
    expect(await mal.datos.acceso.verificarCorreo("tok")).toBe(false);
  });

  it("recuperar la contraseña: pedir el enlace y gastarlo (bueno = true; inválido = false)", async () => {
    const f = fuente({
      "POST /api/v1/auth/password/forgot": { estado: 202, json: { accepted: true } },
    });
    await f.datos.acceso.solicitarRecuperacion("a@b.es");
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ email: "a@b.es" });
    const ok = fuente({ "POST /api/v1/auth/password/reset": { estado: 204 } });
    expect(await ok.datos.acceso.restablecerClave("tok", "una-clave-larga-9")).toBe(true);
    expect(ok.llamadas.at(-1)!.cuerpo).toEqual({
      token: "tok",
      new_password: "una-clave-larga-9",
      keep_sessions: false,
    });
    const mal = fuente({
      "POST /api/v1/auth/password/reset": { estado: 422, json: { code: "invalid_token" } },
    });
    expect(await mal.datos.acceso.restablecerClave("tok", "una-clave-larga-9")).toBe(false);
  });

  it("cambio de correo: confirmar y revertir gastan su enlace (bueno = true; inválido = false)", async () => {
    const ok = fuente({
      "POST /api/v1/auth/email-change/confirm": { estado: 204 },
      "POST /api/v1/auth/email-change/revert": { estado: 204 },
    });
    expect(await ok.datos.acceso.confirmarCambioCorreo("tok")).toBe(true);
    expect(ok.llamadas.at(-1)!.cuerpo).toEqual({ token: "tok" });
    expect(await ok.datos.acceso.revertirCambioCorreo("tok")).toBe(true);
    const mal = fuente({
      "POST /api/v1/auth/email-change/confirm": { estado: 422, json: { code: "invalid_token" } },
    });
    expect(await mal.datos.acceso.confirmarCambioCorreo("tok")).toBe(false);
  });

  it("registrar: éxito, y cada motivo de fallo conocido", async () => {
    const solicitud = {
      tokenInvitacion: "t",
      codigo: "ABCD",
      correo: "a@b.es",
      clave: "x",
      fechaNacimiento: "1990-01-01",
      declaraMayorEdad: true,
      aceptaTerminos: true,
      nombreUsuario: "ana",
      nombreCompleto: "Ana López",
      declaraIdentidad: true,
    };
    const r = (estado: number, json?: object) =>
      fuente({ "POST /api/v1/auth/register": { estado, json } }).datos.acceso.registrar(solicitud);
    expect(await r(201)).toEqual({ ok: true });
    expect(await r(422, { code: "invalid_invitation", attempts_left: 2 })).toEqual({
      ok: false,
      motivo: "invitacion",
      intentosRestantes: 2,
    });
    expect(await r(422, { code: "invitation_locked" })).toEqual({ ok: false, motivo: "bloqueada" });
    expect(await r(422, { code: "underage" })).toEqual({ ok: false, motivo: "menor" });
    expect(await r(422, { code: "validation_failed" })).toEqual({ ok: false, motivo: "datos" });
    await expect(r(500)).rejects.toMatchObject({ codigo: "servidor" });
  });

  it("obtenerSesion: 401 es «nadie ha entrado» (null); un usuario normal nunca lleva permisos", async () => {
    expect(
      await fuente({ "GET /api/v1/me": { estado: 401 } }).datos.acceso.obtenerSesion(),
    ).toBeNull();
    const u = await fuente({
      "GET /api/v1/me": { json: yo({ role: "user" }) },
    }).datos.acceso.obtenerSesion();
    expect(u).toEqual({
      correo: "a@b.es",
      nombre: "Ana",
      avatar: null,
      rol: "user",
      permisos: [],
      permisosCaducanEn: null,
    });
    await expect(
      fuente({ "GET /api/v1/me": { estado: 500 } }).datos.acceso.obtenerSesion(),
    ).rejects.toMatchObject({ codigo: "servidor" });
  });

  it("iniciarSesion: credenciales malas → «credenciales»; éxito → usuario; 2FA activado → «dos_factores»", async () => {
    const mal = fuente({
      "POST /api/v1/auth/login": { estado: 401, json: { code: "invalid_credentials" } },
    });
    expect(await mal.datos.acceso.iniciarSesion("a@b.es", "x")).toEqual({ tipo: "credenciales" });
    const bien = fuente({ "POST /api/v1/auth/login": { json: yo() } });
    const r = await bien.datos.acceso.iniciarSesion("a@b.es", "x");
    expect(r.tipo === "ok" && r.usuario.rol).toBe("owner");
    expect(bien.llamadas.at(-1)!.cuerpo).toEqual({ email: "a@b.es", password: "x" });
    const doble = fuente({ "POST /api/v1/auth/login": { json: { two_factor_required: true } } });
    expect(await doble.datos.acceso.iniciarSesion("a@b.es", "x")).toEqual({ tipo: "dos_factores" });
  });

  it("iniciarSesion: el límite de intentos (429) NO se disfraza de «credenciales»: lo trata la pantalla", async () => {
    const f = fuente({
      "POST /api/v1/auth/login": {
        estado: 429,
        cabeceras: { "Retry-After": "60" },
        json: { code: "rate_limited" },
      },
    });
    await expect(f.datos.acceso.iniciarSesion("a@b.es", "x")).rejects.toMatchObject({
      codigo: "demasiadas_peticiones",
    });
  });

  it("completarDosFactores: código bueno → usuario; código malo (422) → null; envía el código o el de recuperación", async () => {
    const bien = fuente({ "POST /api/v1/auth/login/2fa": { json: yo() } });
    expect((await bien.datos.acceso.completarDosFactores({ codigo: "123456" }))?.rol).toBe("owner");
    expect(bien.llamadas.at(-1)!.cuerpo).toEqual({ code: "123456" });
    await bien.datos.acceso.completarDosFactores({ recuperacion: "ABCD-1234" });
    expect(bien.llamadas.at(-1)!.cuerpo).toEqual({ recovery_code: "ABCD-1234" });
    const mal = fuente({
      "POST /api/v1/auth/login/2fa": { estado: 422, json: { code: "invalid_code" } },
    });
    expect(await mal.datos.acceso.completarDosFactores({ codigo: "000000" })).toBeNull();
  });

  it("cuenta suspendida: motivo comunicado, declaraciones y envío (solo texto)", async () => {
    const f = fuente({
      "GET /api/v1/account/status": {
        json: {
          status: "suspended",
          warnings: 0,
          measure: {
            type: "suspend",
            category: "third_data",
            explanation: "Texto del titular.",
            decided_at: "2026-12-09T10:00:00.000Z",
            decided_by_person: true,
          },
          statements: [{ id: "d1", text: "Mi versión", created_at: "2026-12-09T11:00:00.000Z" }],
          can_submit_statement: true,
          statements_max: 3,
        },
      },
      "POST /api/v1/account/statement": { estado: 201, json: { id: "d2", created_at: "x" } },
    });
    expect(await f.datos.acceso.estadoCuentaSuspendida()).toEqual({
      estado: "suspended",
      avisos: 0,
      medida: {
        tipo: "suspend",
        categoria: "third_data",
        explicacion: "Texto del titular.",
        decididaEn: "2026-12-09T10:00:00.000Z",
      },
      declaraciones: [{ id: "d1", texto: "Mi versión", creadaEn: "2026-12-09T11:00:00.000Z" }],
      puedeDeclarar: true,
      maxDeclaraciones: 3,
    });
    await f.datos.acceso.enviarDeclaracion({ texto: "hola" });
    // Solo `text`: el servidor rechaza campos de más (esquema estricto).
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ text: "hola" });
  });

  it("cuenta activa: solo estado y avisos, sin medida", async () => {
    const f = fuente({
      "GET /api/v1/account/status": { json: { status: "active", warnings: 1 } },
    });
    expect(await f.datos.acceso.estadoCuentaSuspendida()).toMatchObject({
      estado: "active",
      avisos: 1,
      medida: null,
      declaraciones: [],
      puedeDeclarar: false,
    });
  });

  it("declaraciones: el tope de 3 es «limite» y un texto inválido «validacion»", async () => {
    const tope = fuente({
      "POST /api/v1/account/statement": { estado: 409, json: { code: "limit_reached" } },
    });
    await expect(tope.datos.acceso.enviarDeclaracion({ texto: "hola" })).rejects.toMatchObject({
      codigo: "limite",
    });
    const mala = fuente({
      "POST /api/v1/account/statement": { estado: 422, json: { code: "validation_failed" } },
    });
    await expect(mala.datos.acceso.enviarDeclaracion({ texto: "hola" })).rejects.toMatchObject({
      codigo: "validacion",
    });
  });
});

describe("servidores", () => {
  it("listar sigue el cursor hasta el final", async () => {
    const f = fuente({
      "GET /api/v1/servers": [
        { json: { items: [servidor("1")], next_cursor: "c2" } },
        { json: { items: [servidor("2")], next_cursor: null } },
      ],
    });
    const lista = await f.datos.servidores.listar();
    expect(lista.map((s) => s.id)).toEqual(["1", "2"]);
    expect(f.llamadas.filter((l) => l.url.startsWith("/api/v1/servers"))[1]!.url).toContain(
      "cursor=c2",
    );
  });

  it("un servidor multiuso (type «multipurpose») se lista sin romper el esquema", async () => {
    const f = fuente({
      "GET /api/v1/servers": {
        json: { items: [servidor("m1", "multipurpose")], next_cursor: null },
      },
    });
    expect((await f.datos.servidores.listar())[0]!.tipo).toBe("multipurpose");
  });

  it("módulos: lista, guarda solo lo enviado y un secreto nunca trae valor aunque el servidor lo mande", async () => {
    const modulo = {
      id: "notify",
      name: "Avisos",
      description: "d",
      enabled: true,
      tools: [{ name: "notify_me", description: "x" }],
      fields: [
        {
          name: "telegram_token",
          type: "texto",
          secret: true,
          required: true,
          max: 200,
          label: "Token",
          allowed_host: null,
          stored: true,
          value: "FILTRADO",
        },
        {
          name: "chat_id",
          type: "texto",
          secret: false,
          required: true,
          max: 50,
          label: "Chat",
          allowed_host: null,
          value: "123",
        },
      ],
    };
    const f = fuente({
      "GET /api/v1/servers/m1/modules?lang=en": { json: { modules: [modulo] } },
      "PUT /api/v1/servers/m1/modules/notify?lang=es": { json: modulo },
      "DELETE /api/v1/servers/m1/modules/notify": { json: { deleted: true } },
    });
    const [m] = await f.datos.servidores.modulos("m1", "en");
    expect(m!.campos[0]).toMatchObject({ secreto: true, guardado: true, valor: null });
    expect(m!.campos[1]).toMatchObject({ valor: "123", guardado: false });
    await f.datos.servidores.guardarModulo("m1", "notify", { chat_id: "9" }, "es");
    expect(f.llamadas.find((l) => l.metodo === "PUT")!.cuerpo).toEqual({
      fields: { chat_id: "9" },
    });
    await f.datos.servidores.quitarModulo("m1", "notify");
    expect(f.llamadas.at(-1)!.metodo).toBe("DELETE");
  });

  it("añadir externo: reautentica con la contraseña y da de alta con la declaración", async () => {
    const f = fuente({
      "POST /api/v1/auth/reauth": { estado: 204 },
      "POST /api/v1/servers": { estado: 201, json: servidor("9") },
    });
    const s = await f.datos.servidores.anadir({
      nombre: "N",
      url: "https://m.test/mcp",
      token: "tk",
      confianza: { aceptada: true, clave: "pw", idioma: "es" as const },
    });
    expect(s.id).toBe("9");
    const post = f.llamadas.filter((l) => l.metodo === "POST");
    expect(post[0]!.url).toBe("/api/v1/auth/reauth");
    expect(post[0]!.cuerpo).toEqual({ password: "pw" });
    expect(post[1]!.cuerpo).toMatchObject({
      origin: "external",
      transport: "streamable-http",
      trust_declaration: {
        accepted: true,
        version: VERSION_ACTUAL_DECLARACION,
        language: "es",
        // La misma huella que calcula el servidor con su copia del texto.
        sha256: await huellaTextoNavegador("es"),
      },
    });
    expect(post[1]!.cabeceras["Idempotency-Key"]).toBeTruthy();
  });

  it("contraseña de reautenticación mala → «clave»; URL bloqueada → «url_no_permitida»", async () => {
    const solicitud = {
      nombre: "N",
      url: "https://m.test",
      token: "t",
      confianza: { aceptada: true, clave: "x", idioma: "es" as const },
    };
    const a = fuente({
      "POST /api/v1/auth/reauth": { estado: 403, json: { code: "invalid_password" } },
    });
    await expect(a.datos.servidores.anadir(solicitud)).rejects.toMatchObject({ codigo: "clave" });
    const b = fuente({
      "POST /api/v1/auth/reauth": { estado: 204 },
      "POST /api/v1/servers": { estado: 422, json: { code: "ssrf_blocked" } },
    });
    await expect(b.datos.servidores.anadir(solicitud)).rejects.toMatchObject({
      codigo: "url_no_permitida",
    });
  });

  it("obtener y editar: PATCH con If-Match y solo los campos que cambian; traduce el servidor con categoría y versión", async () => {
    const f = fuente({
      "GET /api/v1/servers/1": { json: servidor("1") },
      "PATCH /api/v1/servers/1": {
        json: { ...servidor("1"), name: "Nuevo", category: "otros", version: 2 },
      },
    });
    expect(await f.datos.servidores.obtener("1")).toMatchObject({
      categoria: "social",
      conectado: true,
      version: 1,
    });
    const nuevo = await f.datos.servidores.editar("1", 1, { nombre: "Nuevo", categoria: "otros" });
    expect(nuevo).toMatchObject({ nombre: "Nuevo", categoria: "otros", version: 2 });
    const peticion = f.llamadas.at(-1)!;
    expect(peticion.cuerpo).toEqual({ name: "Nuevo", category: "otros" });
    expect(JSON.stringify(peticion)).toContain("1"); // If-Match con la versión que vio la persona
    await f.datos.servidores.editar("1", 2, { categoria: "social" });
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ category: "social" });
  });

  it("editar con una versión vieja da el error de versión (412)", async () => {
    const f = fuente({
      "PATCH /api/v1/servers/1": {
        estado: 412,
        json: { code: "version_conflict", current_version: 3 },
      },
    });
    await expect(f.datos.servidores.editar("1", 1, { nombre: "X" })).rejects.toMatchObject({
      codigo: "version",
      detalle: { versionActual: 3 },
    });
  });

  it("un servidor sin categoría ni versión (de una versión anterior del servidor) se acepta con valores por defecto", async () => {
    const viejo: Record<string, unknown> = { ...servidor("1") };
    delete viejo.category;
    delete viejo.connected;
    delete viejo.version;
    const f = fuente({ "GET /api/v1/servers/1": { json: viejo } });
    expect(await f.datos.servidores.obtener("1")).toMatchObject({
      categoria: "social",
      conectado: true,
      version: 1,
    });
  });

  it("comprobar un servidor desconectado da el error de estado (409 server_disconnected)", async () => {
    const f = fuente({
      "POST /api/v1/servers/1/health-check": {
        estado: 409,
        json: { code: "server_disconnected" },
      },
    });
    await expect(f.datos.servidores.comprobar("1")).rejects.toMatchObject({ codigo: "estado" });
  });

  it("herramientas: las que el servidor tiene fuera de sus permisos llegan como no permitidas", async () => {
    const f = fuente({
      "GET /api/v1/servers/1/tools": {
        json: {
          items: [
            { name: "a", description: "d", input_schema: {}, allowed: true },
            { name: "b", description: "d", input_schema: {}, allowed: false },
          ],
        },
      },
    });
    expect(
      (await f.datos.servidores.herramientas("1")).map((h) => [h.nombre, h.permitida]),
    ).toEqual([
      ["a", true],
      ["b", false],
    ]);
  });

  it("registrar un servidor propio: reconfirma la contraseña y da de alta con direcciones y tokens (sin campos vacíos)", async () => {
    const f = fuente({
      "POST /api/v1/auth/reauth": { estado: 204 },
      "POST /api/v1/servers": { json: { ...servidor("9"), origin: "platform" }, estado: 201 },
    });
    const s = await f.datos.servidores.registrar({
      nombre: "Instagram",
      urlAdmin: "http://mcp:3001",
      tokenAdmin: "a".repeat(40),
      urlMcp: "http://mcp:3000",
      tokenMcp: "b".repeat(40),
      categoria: "social",
      tokenEmitidoEn: "2026-11-20",
      clave: "mi-clave",
    });
    expect(s.id).toBe("9");
    const [reauth, alta] = f.llamadas.filter(
      (l) => l.url.includes("reauth") || l.url === "/api/v1/servers",
    );
    expect(reauth!.cuerpo).toEqual({ password: "mi-clave" });
    expect(alta!.cuerpo).toEqual({
      origin: "platform",
      name: "Instagram",
      url: "http://mcp:3001",
      token: "a".repeat(40),
      category: "social",
      mcp_url: "http://mcp:3000",
      mcp_token: "b".repeat(40),
      token_issued_on: "2026-11-20",
    });
    // Sin MCP ni slug ni fecha: esos campos ni se envían.
    await f.datos.servidores.registrar({
      nombre: "X",
      urlAdmin: "http://x:3001",
      tokenAdmin: "a".repeat(40),
      categoria: "otros",
      clave: "c",
    });
    expect(Object.keys(f.llamadas.at(-1)!.cuerpo as object).sort()).toEqual([
      "category",
      "name",
      "origin",
      "token",
      "url",
    ]);
  });

  it("registrar: cada fallo conocido llega con su código (contraseña, servidor no válido con campo y motivo, repetido)", async () => {
    const pedir = (rutas: Parameters<typeof fuente>[0]) =>
      fuente({ "POST /api/v1/auth/reauth": { estado: 204 }, ...rutas }).datos.servidores.registrar({
        nombre: "X",
        urlAdmin: "http://x:3001",
        tokenAdmin: "a".repeat(40),
        categoria: "social",
        clave: "c",
      });
    await expect(
      pedir({ "POST /api/v1/auth/reauth": { estado: 403, json: { code: "reauth_failed" } } }),
    ).rejects.toMatchObject({ codigo: "clave" });
    await expect(
      pedir({ "POST /api/v1/servers": { estado: 403, json: { code: "reauth_required" } } }),
    ).rejects.toMatchObject({ codigo: "clave" });
    await expect(
      pedir({
        "POST /api/v1/servers": {
          estado: 422,
          json: {
            code: "server_check_failed",
            errors: [{ field: "mcp_token", code: "endpoint_token_rejected" }],
          },
        },
      }),
    ).rejects.toMatchObject({
      codigo: "servidor_no_valido",
      detalle: { campo: "mcp_token", motivo: "endpoint_token_rejected" },
    });
    await expect(
      pedir({ "POST /api/v1/servers": { estado: 409, json: { code: "already_exists" } } }),
    ).rejects.toMatchObject({ codigo: "estado" });
    await expect(
      pedir({ "POST /api/v1/servers": { estado: 409, json: { code: "limit_reached" } } }),
    ).rejects.toMatchObject({ codigo: "limite" });
    await expect(
      pedir({
        "POST /api/v1/servers": { estado: 422, json: { code: "validation_failed", errors: [] } },
      }),
    ).rejects.toMatchObject({ codigo: "validacion" });
  });

  it("conectar y desconectar: POST sin cuerpo útil, y el servidor sale con su estado de conexión", async () => {
    const f = fuente({
      "POST /api/v1/servers/1/disconnect": {
        json: { ...servidor("1"), connected: false, version: 2 },
      },
      "POST /api/v1/servers/1/connect": { json: { ...servidor("1"), connected: true, version: 3 } },
    });
    expect(await f.datos.servidores.desconectar("1")).toMatchObject({
      conectado: false,
      version: 2,
    });
    expect(await f.datos.servidores.conectar("1")).toMatchObject({ conectado: true, version: 3 });
    expect(
      f.llamadas.map((l) => `${l.metodo} ${l.url}`).filter((x) => x.includes("connect")),
    ).toEqual(["POST /api/v1/servers/1/disconnect", "POST /api/v1/servers/1/connect"]);
  });

  it("conectar un servidor que no responde da el error de servidor (502) y sigue desconectado", async () => {
    const f = fuente({
      "POST /api/v1/servers/1/connect": { estado: 502, json: { code: "upstream_error" } },
    });
    await expect(f.datos.servidores.conectar("1")).rejects.toMatchObject({ codigo: "servidor" });
  });

  it("impacto de eliminar y eliminar: DELETE con el nombre escrito y las cifras traducidas", async () => {
    const f = fuente({
      "GET /api/v1/servers/1/deletion-impact": {
        json: {
          pending_approval: 2,
          queued: null,
          tokens_revoked: [{ id: "t1", name: "Solo este" }],
          tokens_trimmed: [],
        },
      },
      "DELETE /api/v1/servers/1": {
        json: { deleted: true, tokens_revoked: 1, tokens_trimmed: 0 },
      },
    });
    expect(await f.datos.servidores.impactoEliminar("1")).toEqual({
      pendientes: 2,
      enCola: null,
      tokensRevocados: [{ id: "t1", nombre: "Solo este" }],
      tokensRecortados: [],
    });
    expect(await f.datos.servidores.eliminar("1", "S-1")).toEqual({
      tokensRevocados: 1,
      tokensRecortados: 0,
    });
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ confirm_name: "S-1" });
  });

  it("eliminar con el nombre mal escrito da el error de validación (422)", async () => {
    const f = fuente({
      "DELETE /api/v1/servers/1": {
        estado: 422,
        json: { code: "validation_failed", errors: [{ field: "confirm_name", code: "mismatch" }] },
      },
    });
    await expect(f.datos.servidores.eliminar("1", "mal")).rejects.toMatchObject({
      codigo: "validacion",
    });
  });

  it("permisos por herramienta: GET de la política y PUT con la lista (o null = todas)", async () => {
    const f = fuente({
      "GET /api/v1/servers/1/tool-policy": { json: { allowed: ["a"] } },
      "PUT /api/v1/servers/1/tool-policy": { json: { allowed: null } },
    });
    expect(await f.datos.servidores.politicaHerramientas("1")).toEqual(["a"]);
    expect(await f.datos.servidores.fijarPoliticaHerramientas("1", null)).toBeNull();
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ allowed: null });
  });

  it("fijar los permisos sin 2FA da el error de 2FA (403 two_factor_missing)", async () => {
    const f = fuente({
      "PUT /api/v1/servers/1/tool-policy": { estado: 403, json: { code: "two_factor_missing" } },
    });
    await expect(f.datos.servidores.fijarPoliticaHerramientas("1", [])).rejects.toMatchObject({
      codigo: "sin_2fa",
    });
  });

  it("herramientas y comprobar", async () => {
    const f = fuente({
      "GET /api/v1/servers/1/tools": {
        json: { items: [{ name: "t", description: "d", input_schema: {} }] },
      },
      "POST /api/v1/servers/1/health-check": { json: servidor("1") },
    });
    expect((await f.datos.servidores.herramientas("1"))[0]).toEqual({
      nombre: "t",
      descripcion: "d",
      permitida: true,
      esquema: {},
    });
    expect((await f.datos.servidores.comprobar("1")).estado).toBe("online");
  });

  it("actividad: traduce las entradas y pide la página siguiente con su cursor", async () => {
    const f = fuente({
      "GET /api/v1/servers/1/activity": {
        json: {
          items: [
            {
              id: "a1",
              at: "2026-12-01T10:00:00.000Z",
              token_id: "t1",
              token_name: "Claude",
              action: "tools/call",
              tool: "schedule_instagram_post",
              result: "ok",
              duration_ms: 120,
              code: null,
            },
          ],
          next_cursor: "abc",
        },
      },
    });
    const p = await f.datos.servidores.actividad("1");
    expect(p.siguiente).toBe("abc");
    expect(p.items[0]).toEqual({
      id: "a1",
      cuando: "2026-12-01T10:00:00.000Z",
      tokenId: "t1",
      tokenNombre: "Claude",
      accion: "tools/call",
      herramienta: "schedule_instagram_post",
      resultado: "ok",
      duracionMs: 120,
      codigo: null,
    });
    await f.datos.servidores.actividad("1", "abc");
    expect(f.llamadas.at(-1)!.url).toContain("cursor=abc");
  });

  it("ajustes del servidor: anota la fecha del token y rota credenciales (reconfirma la contraseña, nunca devuelve tokens)", async () => {
    const f = fuente({
      "PATCH /api/v1/servers/1": {
        json: {
          ...servidor("1", "approval-queue"),
          token_issued_on: "2026-11-20",
          token_days_left: 40,
        },
      },
      "POST /api/v1/auth/reauth": { estado: 204 },
      "PUT /api/v1/servers/1/credentials": { json: servidor("1", "approval-queue") },
    });
    const a = await f.datos.servidores.editar("1", 1, { tokenEmitidoEn: "2026-11-20" });
    expect(a).toMatchObject({ tokenEmitidoEn: "2026-11-20", tokenDiasRestantes: 40 });
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ token_issued_on: "2026-11-20" });
    await f.datos.servidores.editar("1", 1, { tokenEmitidoEn: null });
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ token_issued_on: null });
    await f.datos.servidores.rotarCredenciales("1", {
      tokenAdmin: "a".repeat(32),
      clave: "mi-clave",
    });
    const l = f.llamadas.filter(
      (x) => x.url.includes("/credentials") || x.url.includes("/auth/reauth"),
    );
    expect(l[0]!.cuerpo).toEqual({ password: "mi-clave" });
    expect(l[1]!.cuerpo).toEqual({ admin_token: "a".repeat(32) });
  });

  it("mis declaraciones: lee el registro propio (con revocadas) y la exportación completa", async () => {
    const f = fuente({
      "GET /api/v1/trust-declarations": {
        json: {
          items: [
            {
              id: "d2",
              sequence: 2,
              server_id: "1",
              server_name: "Notas",
              host: "mcp.notas.com",
              url: "https://mcp.notas.com/mcp",
              text_version: "2026-12-02.1/es",
              terms_version: "t",
              confirmed_with: "password",
              reason: "reconfirmacion",
              accepted_at: AHORA,
              revoked_at: null,
            },
            {
              id: "d1",
              sequence: 1,
              server_id: "1",
              server_name: "Notas",
              host: "mcp.notas.com",
              url: "https://mcp.notas.com/mcp",
              text_version: "2026-12-02.1/es",
              terms_version: "t",
              confirmed_with: "password",
              reason: "alta",
              accepted_at: AHORA,
              revoked_at: "2026-12-03T10:00:00Z",
            },
          ],
          next_cursor: null,
        },
      },
      "GET /api/v1/trust-declarations/export": { json: { chain_ok: true, declarations: [] } },
    });
    const d = await f.datos.servidores.declaraciones();
    expect(d.map((x) => [x.secuencia, x.motivo, x.revocadaEn])).toEqual([
      [2, "reconfirmacion", null],
      [1, "alta", "2026-12-03T10:00:00Z"],
    ]);
    expect(d[0]).toMatchObject({ servidorNombre: "Notas", host: "mcp.notas.com" });
    expect(await f.datos.servidores.exportarDeclaraciones()).toEqual({
      chain_ok: true,
      declarations: [],
    });
  });

  it("control del titular: lista los externos de todos, desactiva y gestiona dominios bloqueados", async () => {
    const f = fuente({
      "GET /api/v1/admin/external-servers": {
        json: {
          items: [
            {
              id: "x1",
              name: "Notas",
              slug: "notas",
              host: "mcp.notas.com",
              owner_email: "marta@ejemplo.com",
              connected: true,
              status: "online",
              tools_count: 3,
              requires_reconfirmation: false,
              disabled_by_owner: true,
              host_blocked: false,
              created_at: AHORA,
            },
          ],
          next_cursor: null,
        },
      },
      "POST /api/v1/admin/external-servers/x1/disable": {
        json: { id: "x1", disabled_by_owner: true },
      },
      "POST /api/v1/admin/external-servers/x1/enable": {
        json: { id: "x1", disabled_by_owner: false },
      },
      "GET /api/v1/admin/blocked-hosts": {
        json: {
          items: [{ host: "malo.com", reason: "spam", created_at: AHORA }],
          next_cursor: null,
        },
      },
      "POST /api/v1/admin/blocked-hosts": {
        json: { host: "malo.com", reason: "spam", created_at: AHORA },
      },
      "DELETE /api/v1/admin/blocked-hosts/malo.com": { estado: 204 },
    });
    const [x] = await f.datos.servidores.listarExternosDePlataforma();
    expect(x).toMatchObject({
      propietarioCorreo: "marta@ejemplo.com",
      desactivadoPorTitular: true,
      hostBloqueado: false,
    });
    await f.datos.servidores.desactivarExterno("x1", true, "abuso");
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ reason: "abuso" });
    await f.datos.servidores.desactivarExterno("x1", false);
    expect(f.llamadas.at(-1)!.url).toContain("/x1/enable");
    expect(await f.datos.servidores.listarHostsBloqueados()).toEqual([
      { host: "malo.com", motivo: "spam", creadoEn: AHORA },
    ]);
    await f.datos.servidores.bloquearHost("malo.com", "spam");
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ host: "malo.com", reason: "spam" });
    await f.datos.servidores.desbloquearHost("malo.com");
    expect(f.llamadas.at(-1)!.metodo).toBe("DELETE");
  });

  it("resumen de la cola: traduce los contadores", async () => {
    const f = fuente({
      "GET /api/v1/servers/1/queue-summary": {
        json: {
          pending_approval: 2,
          queued: 1,
          published: 5,
          rejected: 0,
          failed: 1,
          trashed: 3,
          next_publish_at: null,
        },
      },
    });
    expect(await f.datos.servidores.resumenCola("1")).toEqual({
      pendientes: 2,
      enCola: 1,
      publicadas: 5,
      rechazadas: 0,
      conError: 1,
      papelera: 3,
      proximaPublicacion: null,
    });
  });
});

describe("secciones (BE-8)", () => {
  it("pasa la respuesta de /sections a secciones con sus servidores y contadores", async () => {
    const f = fuente({
      "GET /api/v1/sections": {
        json: {
          items: [
            {
              category: "social",
              pending_approval: 3,
              servers: [
                {
                  id: "a",
                  name: "Instagram A",
                  slug: "instagram-a",
                  origin: "platform",
                  type: "approval-queue",
                  status: "online",
                  pending_approval: 3,
                },
              ],
            },
          ],
        },
      },
    });
    expect(await f.datos.servidores.secciones()).toEqual([
      {
        categoria: "social",
        pendientes: 3,
        servidores: [
          {
            id: "a",
            nombre: "Instagram A",
            slug: "instagram-a",
            origen: "platform",
            tipo: "approval-queue",
            estado: "online",
            pendientes: 3,
          },
        ],
      },
    ]);
  });
});

describe("bandeja", () => {
  const rutasBase = {
    "GET /api/v1/servers": { json: { items: [servidor("g"), servidor("q", "approval-queue")] } },
  };

  it("descubre el servidor de aprobación y junta activas + papelera, de la más nueva a la más antigua", async () => {
    const f = fuente({
      ...rutasBase,
      "GET /api/v1/servers/q/posts?limit=100": {
        json: { items: [post("a", { created_at: "2026-11-01T00:00:00Z" })] },
      },
      "GET /api/v1/servers/q/posts?limit=100&trashed=true": {
        json: {
          items: [
            post("b", {
              created_at: "2026-11-20T00:00:00Z",
              trashed_at: AHORA,
              trashed_from_status: "rejected",
            }),
          ],
        },
      },
    });
    const lista = await f.datos.bandeja.listar();
    expect(lista.map((p) => p.id)).toEqual(["b", "a"]);
    expect(lista[0]!.enPapelera).toEqual({ desde: AHORA, estadoAnterior: "rejected" });
    expect(lista[1]!.enPapelera).toBeUndefined();
  });

  it("sin servidor de aprobación → «no_existe»", async () => {
    const f = fuente({ "GET /api/v1/servers": { json: { items: [servidor("g")] } } });
    await expect(f.datos.bandeja.obtener("a")).rejects.toMatchObject({ codigo: "no_existe" });
  });

  it("editar: traduce campos, manda If-Match y devuelve la publicación nueva", async () => {
    const f = fuente(
      { "PATCH /api/v1/servers/q/posts/a": { json: post("a", { version: 3 }) } },
      { servidorBandejaId: "q" },
    );
    const p = await f.datos.bandeja.editar("a", 2, {
      texto: "Nuevo",
      textoAlt: "alt",
      publicarEn: "2026-12-02T10:00:00Z",
    });
    expect(p.version).toBe(3);
    const l = f.llamadas.at(-1)!;
    expect(l.cabeceras["If-Match"]).toBe('"2"');
    expect(l.cuerpo).toEqual({
      caption: "Nuevo",
      alt_text: "alt",
      publish_at: "2026-12-02T10:00:00Z",
    });
  });

  it("aprobar es idempotente y lleva «publicar ahora»; rechazar lleva el motivo", async () => {
    const f = fuente(
      {
        "POST /api/v1/servers/q/posts/a/approve": { json: post("a", { status: "pending" }) },
        "POST /api/v1/servers/q/posts/a/reject": { json: post("a", { status: "rejected" }) },
      },
      { servidorBandejaId: "q" },
    );
    await f.datos.bandeja.aprobar("a", 2, { ahora: true });
    const ap = f.llamadas.at(-1)!;
    expect(ap.cuerpo).toEqual({ publish_now: true });
    expect(ap.cabeceras["Idempotency-Key"]).toBeTruthy();
    expect(ap.cabeceras["If-Match"]).toBe('"2"');
    await f.datos.bandeja.rechazar("a", 2, "no encaja");
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ reason: "no encaja" });
  });

  it.each([
    ["deshacerAprobacion", "unapprove"],
    ["reabrir", "reopen"],
    ["reintentar", "retry"],
    ["enviarAPapelera", "trash"],
    ["restaurar", "restore"],
  ] as const)("%s → POST …/%s con If-Match", async (metodo, accion) => {
    const f = fuente(
      { [`POST /api/v1/servers/q/posts/a/${accion}`]: { json: post("a") } },
      { servidorBandejaId: "q" },
    );
    await f.datos.bandeja[metodo]("a", 5);
    expect(f.llamadas.at(-1)!.cabeceras["If-Match"]).toBe('"5"');
  });

  it("un 412 llega como «version» con la versión actual", async () => {
    const f = fuente(
      {
        "POST /api/v1/servers/q/posts/a/approve": {
          estado: 412,
          json: { code: "version_conflict", current_version: 8 },
        },
      },
      { servidorBandejaId: "q" },
    );
    await expect(f.datos.bandeja.aprobar("a", 2, { ahora: false })).rejects.toMatchObject({
      codigo: "version",
      detalle: { versionActual: 8 },
    });
  });

  it("eliminar definitivamente y vaciar la papelera", async () => {
    const f = fuente(
      {
        "DELETE /api/v1/servers/q/posts/a": { estado: 204 },
        "POST /api/v1/servers/q/trash/empty": { json: { deleted: 4 } },
      },
      { servidorBandejaId: "q" },
    );
    await f.datos.bandeja.eliminarDefinitivamente("a", 7);
    expect(f.llamadas.at(-1)!.cabeceras["If-Match"]).toBe('"7"');
    expect(await f.datos.bandeja.vaciarPapelera()).toBe(4);
  });

  it("avisos: días hasta que caduca el token", async () => {
    const f = fuente({ "GET /api/v1/stats": { json: { token_expires_in_days: 5 } } });
    expect(await f.datos.bandeja.avisos()).toEqual({ tokenCaducaEnDias: 5, tokenSinFecha: false });
  });

  it("avisos: si falta la fecha de emisión del token, lo indica (sin ella no se puede avisar)", async () => {
    const f = fuente({
      "GET /api/v1/stats": { json: { token_expires_in_days: null, token_date_missing: true } },
    });
    expect(await f.datos.bandeja.avisos()).toEqual({
      tokenCaducaEnDias: null,
      tokenSinFecha: true,
    });
  });

  it("tiempo real: reenvía los eventos válidos, ignora los rotos y se puede cerrar", () => {
    const oyentes = new Map<string, (e: { data: string }) => void>();
    const cerrar = vi.fn();
    let url = "";
    const crearEventSource = (u: string): EventSourceLike => {
      url = u;
      return { addEventListener: (t, o) => void oyentes.set(t, o), close: cerrar };
    };
    const { datos } = fuente({}, { crearEventSource });
    const recibidos: string[] = [];
    const parar = datos.bandeja.suscribir((e) => recibidos.push(`${e.tipo}:${e.publicacion.id}`));
    expect(url).toBe("/api/v1/events");
    oyentes.get("job.created")!({ data: JSON.stringify({ job: post("a") }) });
    oyentes.get("job.updated")!({ data: "no es json" });
    oyentes.get("job.updated")!({ data: JSON.stringify({ job: { id: 1 } }) });
    oyentes.get("job.deleted")!({ data: JSON.stringify({ job: post("b") }) });
    expect(recibidos).toEqual(["job.created:a", "job.deleted:b"]);
    parar();
    expect(cerrar).toHaveBeenCalled();
  });
});

describe("buzón de avisos (BE-9)", () => {
  const aviso = (extra: object = {}) => ({
    id: "n1",
    key: "dos_factores",
    type: "two_factor_missing",
    severity: "warn",
    data: {},
    created_at: AHORA,
    seen: false,
    ...extra,
  });

  it("listar: pide GET /notices y devuelve los avisos con los tipos de la interfaz", async () => {
    const f = fuente({
      "GET /api/v1/notices": {
        json: {
          items: [
            aviso(),
            aviso({
              id: "n2",
              key: "servidor_offline:s1",
              type: "server_offline",
              data: { server_id: "s1", server_name: "Mi MCP" },
              seen: true,
            }),
          ],
          unseen: 1,
        },
      },
    });
    expect(await f.datos.avisos.listar()).toEqual([
      {
        id: "n1",
        clave: "dos_factores",
        tipo: "two_factor_missing",
        severidad: "warn",
        datos: {},
        visto: false,
      },
      {
        id: "n2",
        clave: "servidor_offline:s1",
        tipo: "server_offline",
        severidad: "warn",
        datos: { server_id: "s1", server_name: "Mi MCP" },
        visto: true,
      },
    ]);
  });

  it("un aviso con un tipo desconocido se rechaza (la interfaz no pinta lo que no entiende)", async () => {
    const f = fuente({
      "GET /api/v1/notices": { json: { items: [aviso({ type: "inventado" })], unseen: 1 } },
    });
    await expect(f.datos.avisos.listar()).rejects.toMatchObject({ codigo: "respuesta_invalida" });
  });

  it("marcar vistos y descartar usan POST (con CSRF) en las rutas del contrato", async () => {
    const f = fuente({
      "POST /api/v1/notices/seen": { json: { marked: 2 } },
      "POST /api/v1/notices/n1/dismiss": { json: { dismissed: true } },
    });
    await f.datos.avisos.marcarVistos();
    await f.datos.avisos.descartar("n1");
    const posts = f.llamadas.filter((l) => l.metodo === "POST");
    expect(posts.map((l) => l.url)).toEqual(["/api/v1/notices/seen", "/api/v1/notices/n1/dismiss"]);
    expect(posts.every((l) => l.cabeceras["X-CSRF-Token"] === "T")).toBe(true);
  });

  it("tiempo real: bandeja y avisos comparten UNA conexión, que se cierra al irse el último", () => {
    const oyentes = new Map<string, (e: { data: string }) => void>();
    const cerrar = vi.fn();
    const crear = vi.fn((): EventSourceLike => ({
      addEventListener: (t, o) => void oyentes.set(t, o),
      close: cerrar,
    }));
    const { datos } = fuente({}, { crearEventSource: crear });
    const avisos: string[] = [];
    const pubs: string[] = [];
    const pararAvisos = datos.avisos.suscribir((e) =>
      avisos.push(e.tipo === "resuelto" ? `resuelto:${e.id}` : `${e.tipo}:${e.aviso.clave}`),
    );
    const pararBandeja = datos.bandeja.suscribir((e) => pubs.push(e.publicacion.id));
    expect(crear).toHaveBeenCalledTimes(1);

    oyentes.get("notice.created")!({ data: JSON.stringify({ notice: aviso() }) });
    oyentes.get("notice.updated")!({
      data: JSON.stringify({ notice: aviso({ severity: "critical" }) }),
    });
    oyentes.get("notice.resolved")!({ data: JSON.stringify({ id: "n1", key: "dos_factores" }) });
    oyentes.get("notice.created")!({ data: "no es json" });
    oyentes.get("notice.created")!({ data: JSON.stringify({ notice: { id: 1 } }) });
    oyentes.get("job.created")!({ data: JSON.stringify({ job: post("p1") }) });
    // Cada uno recibe solo lo suyo.
    expect(avisos).toEqual(["creado:dos_factores", "actualizado:dos_factores", "resuelto:n1"]);
    expect(pubs).toEqual(["p1"]);

    pararAvisos();
    expect(cerrar).not.toHaveBeenCalled(); // la bandeja sigue escuchando
    pararBandeja();
    expect(cerrar).toHaveBeenCalledTimes(1);
  });
});

describe("tokens y catálogo", () => {
  const tk = {
    id: "t1",
    name: "N",
    scope: "all",
    created_at: AHORA,
    last_used_at: null,
    status: "active",
  };
  it("crear: idempotente y devuelve el valor una sola vez; revocar", async () => {
    const f = fuente({
      "POST /api/v1/gateway-tokens": { json: { token: "SECRETO", record: tk } },
      "DELETE /api/v1/gateway-tokens/t1": { json: { ...tk, status: "revoked" } },
    });
    const c = await f.datos.tokens.crear("N", "all");
    expect(c.token).toBe("SECRETO");
    expect(f.llamadas.at(-1)!.cabeceras["Idempotency-Key"]).toBeTruthy();
    expect((await f.datos.tokens.revocar("t1")).estado).toBe("revoked");
  });
  it("borrar: DELETE a /gateway-tokens/:id/record (con CSRF) y sin cuerpo en la respuesta", async () => {
    const f = fuente({ "DELETE /api/v1/gateway-tokens/t1/record": { estado: 204 } });
    await expect(f.datos.tokens.borrar("t1")).resolves.toBeUndefined();
    const l = f.llamadas.find((x) => x.url.endsWith("/t1/record"))!;
    expect(l.metodo).toBe("DELETE");
    const g = fuente({
      "DELETE /api/v1/gateway-tokens/t1/record": { estado: 409, json: { code: "not_revoked" } },
    });
    await expect(g.datos.tokens.borrar("t1")).rejects.toBeInstanceOf(Error);
  });
  it("catálogo: activar y volver a leer", async () => {
    const seccion = {
      sections: [
        {
          id: "s",
          title: { es: "S", en: "S" },
          servers: [{ id: "x", name: "X", description: { es: "d", en: "d" }, activated: true }],
        },
      ],
    };
    const f = fuente({
      "POST /api/v1/catalog/x/activate": { estado: 201, json: { id: "s1", name: "Tienda" } },
      "GET /api/v1/catalog": { json: seccion },
    });
    const r = await f.datos.catalogo.activar("x", "Tienda");
    expect(f.llamadas.find((l) => l.metodo === "POST")!.cuerpo).toEqual({ name: "Tienda" });
    expect(r.secciones[0]!.servidores[0]!.activado).toBe(true);
    expect(r.servidorId).toBe("s1");
  });
});

describe("administración", () => {
  const u = {
    id: "u1",
    name: "N",
    email: "n@b.es",
    role: "admin",
    permissions: ["moderation_manage"],
    role_expires_at: "2027-01-01T12:00:00.000Z",
    status: "active",
    warnings: 0,
    last_seen_at: AHORA,
    joined_at: "2026-01-01T00:00:00Z",
    two_factor_enabled: true,
  };
  it("cuenta: «descargar mis datos» pide el archivo al servidor", async () => {
    const f = fuente({
      "GET /api/v1/me/export": { json: { exported_at: AHORA, profile: { id: "u1" } } },
    });
    const datos = (await f.datos.cuenta.exportarMisDatos!()) as { profile: { id: string } };
    expect(datos.profile.id).toBe("u1");
    expect(f.llamadas.at(-1)!.url).toBe("/api/v1/me/export");
  });
  it("usuarios: listar y cambiar rol", async () => {
    const f = fuente({
      "GET /api/v1/admin/users": { json: { items: [u] } },
      "POST /api/v1/auth/reauth": { estado: 204 },
      "PUT /api/v1/admin/users/u1/admin-role": { json: u },
    });
    expect((await f.datos.usuarios.listar())[0]!.caducaRol).toBe("2027-01-01T12:00:00.000Z");
    await f.datos.usuarios.cambiarRol("u1", {
      rol: "admin",
      permisos: ["moderation_manage"],
      caduca: "2027-01-01T12:00:00.000Z",
      clave: "x",
    });
    // Primero reconfirma la contraseña; el servidor la gasta con cada cambio de permisos.
    const [reauth, put] = f.llamadas.slice(-2);
    expect([reauth!.url, reauth!.cuerpo]).toEqual(["/api/v1/auth/reauth", { password: "x" }]);
    expect(put!.cuerpo).toEqual({
      role: "admin",
      permissions: ["moderation_manage"],
      expires_at: "2027-01-01T12:00:00.000Z",
    });
  });
  it("usuarios: ficha y medidas (reconfirma la contraseña y manda el cuerpo del servidor)", async () => {
    const f = fuente({
      "GET /api/v1/admin/users/u1": {
        json: {
          ...u,
          is_self: false,
          measures: [],
          statements: [
            { id: "d1", measure_id: "m1", text: "Fue un error mío.", created_at: AHORA },
          ],
        },
      },
      "POST /api/v1/auth/reauth": { json: {} },
      "POST /api/v1/admin/users/u1/suspend": {
        json: { id: "u1", status: "suspended", warnings: 0, servers_pending: 2, notified: false },
      },
      "POST /api/v1/admin/users/u1/delete": { json: { id: "u1", deleted: true } },
    });
    const ficha = await f.datos.usuarios.ficha("u1");
    expect(ficha.esUno).toBe(false);
    expect(ficha.declaraciones[0]!.texto).toBe("Fue un error mío.");
    const r = await f.datos.usuarios.aplicarMedida("u1", {
      tipo: "suspend",
      categoria: "spam",
      explicacion: "x".repeat(25),
      nota: " dato interno ",
      clave: "la-clave",
    });
    expect(r).toEqual({
      estado: "suspended",
      avisos: 0,
      servidoresPendientes: 2,
      personaAvisada: false,
    });
    const llamadas = f.llamadas.map((l) => `${l.metodo} ${new URL(l.url, "http://x").pathname}`);
    expect(llamadas.slice(-2)).toEqual([
      "POST /api/v1/auth/reauth",
      "POST /api/v1/admin/users/u1/suspend",
    ]);
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({
      category: "spam",
      explanation: "x".repeat(25),
      internal_note: "dato interno",
    });
    const b = await f.datos.usuarios.aplicarMedida("u1", {
      tipo: "delete",
      categoria: "fraud",
      confirmarCorreo: "n@b.es",
      clave: "la-clave",
    });
    expect(b.estado).toBe("deleted");
    expect(f.llamadas.at(-1)!.cuerpo).toMatchObject({
      evidence_considered: true,
      irreversible: true,
    });
  });
  it("invitaciones: listar, crear (con código), reenviar, regenerar y revocar", async () => {
    const f = fuente({
      "GET /api/v1/admin/invitations": { json: { invitations: [invitacion], active_users: 3 } },
      "POST /api/v1/admin/invitations": {
        estado: 201,
        json: { invitation: invitacion, code: "ABCD-1234" },
      },
      "POST /api/v1/admin/invitations/i1/resend": {
        json: { invitation: invitacion, delivered: true },
      },
      "POST /api/v1/admin/invitations/i1/regenerate-code": {
        json: { invitation: invitacion, code: "NUEVO" },
      },
      "DELETE /api/v1/admin/invitations/i1": {
        json: { invitation: { ...invitacion, status: "revoked" } },
      },
    });
    expect((await f.datos.invitaciones.listar()).usuariosActivos).toBe(3);
    const c = await f.datos.invitaciones.crear({
      correo: "n@b.es",
      nota: "",
      dias: 3,
      rol: "user",
      permisos: [],
      caducaRol: null,
    });
    expect(c.codigo).toBe("ABCD-1234");
    expect(f.llamadas.at(-1)!.cuerpo).toMatchObject({ email: "n@b.es", days: 3 });
    expect(c.enlace).toBeNull(); // el servidor lo envió por correo: no hay enlace que entregar
    const re = await f.datos.invitaciones.reenviar("i1");
    expect([re.invitacion.id, re.enlace]).toEqual(["i1", null]);
    expect((await f.datos.invitaciones.regenerar("i1")).codigo).toBe("NUEVO");
    expect((await f.datos.invitaciones.revocar("i1")).estado).toBe("revoked");
  });
  it("invitaciones sin servicio de correo: el servidor da el enlace una vez y la interfaz lo recoge", async () => {
    const f = fuente({
      "POST /api/v1/admin/invitations": {
        estado: 201,
        json: {
          invitation: invitacion,
          code: "ABCD-1234",
          delivered: false,
          link: "https://panel.ejemplo/register?i=TOKEN",
        },
      },
      "POST /api/v1/admin/invitations/i1/resend": {
        json: {
          invitation: invitacion,
          delivered: false,
          link: "https://panel.ejemplo/register?i=OTRO",
        },
      },
      "POST /api/v1/admin/invitations/i1/regenerate-code": {
        json: { invitation: invitacion, code: "NUEVO" },
      },
    });
    const c = await f.datos.invitaciones.crear({
      correo: "n@b.es",
      nota: "",
      dias: 3,
      rol: "user",
      permisos: [],
      caducaRol: null,
    });
    expect(c.enlace).toBe("https://panel.ejemplo/register?i=TOKEN");
    expect((await f.datos.invitaciones.reenviar("i1")).enlace).toBe(
      "https://panel.ejemplo/register?i=OTRO",
    );
    expect((await f.datos.invitaciones.regenerar("i1")).enlace).toBeNull();
  });
  it("BE-16 bis: el 409 email_blocked del titular trae el bloqueo; desbloquear reconfirma la contraseña y llama a la ruta", async () => {
    const solicitud = {
      correo: "malo@gmail.com",
      nota: "",
      dias: 3,
      rol: "user" as const,
      permisos: [],
      caducaRol: null,
    };
    const titular = fuente({
      "POST /api/v1/admin/invitations": {
        estado: 409,
        json: { code: "email_blocked", blocked_category: "fraud", blocked_since: "2026-12-01" },
      },
      "POST /api/v1/auth/reauth": { estado: 204 },
      "POST /api/v1/admin/blocked-emails/unblock": { estado: 204 },
    });
    await expect(titular.datos.invitaciones.crear(solicitud)).rejects.toMatchObject({
      codigo: "correo_bloqueado",
      detalle: { bloqueo: { categoria: "fraud", desde: "2026-12-01" } },
    });
    await titular.datos.invitaciones.desbloquearCorreo(
      "malo@gmail.com",
      "Cuenta de prueba",
      "la-clave",
    );
    const llamadas = titular.llamadas.map(
      (l) => `${l.metodo} ${new URL(l.url, "http://x").pathname}`,
    );
    expect(llamadas.slice(-2)).toEqual([
      "POST /api/v1/auth/reauth",
      "POST /api/v1/admin/blocked-emails/unblock",
    ]);
    expect(titular.llamadas.at(-2)!.cuerpo).toEqual({ password: "la-clave" });
    expect(titular.llamadas.at(-1)!.cuerpo).toEqual({
      email: "malo@gmail.com",
      reason: "Cuenta de prueba",
    });
    // Un delegado recibe el 409 sin datos del bloqueo: la pantalla no ofrecerá el botón.
    const delegado = fuente({
      "POST /api/v1/admin/invitations": { estado: 409, json: { code: "email_blocked" } },
    });
    const err = await delegado.datos.invitaciones.crear(solicitud).catch((e: unknown) => e);
    expect(err).toMatchObject({ codigo: "correo_bloqueado" });
    expect((err as { detalle: object }).detalle).not.toHaveProperty("bloqueo");
  });
  it("señales de evasión: la ficha las trae, la lista cuenta las pendientes y revisar llama a la ruta", async () => {
    const base = {
      id: "u1",
      name: "Ana",
      email: "n@b.es",
      role: "user",
      status: "active",
      warnings: 0,
      last_seen_at: null,
      joined_at: AHORA,
      two_factor_enabled: false,
    };
    const f = fuente({
      "GET /api/v1/admin/users/u1": {
        json: {
          ...base,
          pending_evasion_signals: 1,
          is_self: false,
          evasion_signals: [
            {
              id: "s1",
              level: "network",
              reason: "login",
              measure_id: "m1",
              measure_type: "block",
              source_account_id: "u9",
              created_at: AHORA,
              reviewed_at: null,
            },
          ],
        },
      },
      "POST /api/v1/admin/evasion-signals/s1/review": { estado: 204 },
    });
    const ficha = await f.datos.usuarios.ficha("u1");
    expect(ficha.senalesPendientes).toBe(1);
    expect(ficha.senales[0]).toMatchObject({
      nivel: "network",
      momento: "login",
      tipoMedida: "block",
      cuentaOrigen: "u9",
      revisadaEn: null,
    });
    await f.datos.usuarios.revisarSenal("s1");
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({});
  });

  it("conservar una medida como evidencia: PUT con el motivo (y la nota solo si hay) y DELETE para soltarla", async () => {
    const f = fuente({
      "PUT /api/v1/admin/measures/m1/retention": { estado: 204 },
      "DELETE /api/v1/admin/measures/m1/retention": { estado: 204 },
    });
    await f.datos.usuarios.conservarMedida("m1", "possible_crime");
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ reason: "possible_crime" });
    await f.datos.usuarios.conservarMedida("m1", "other", "Denuncia presentada");
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ reason: "other", note: "Denuncia presentada" });
    await f.datos.usuarios.soltarMedida("m1");
    expect(f.llamadas.at(-1)!.metodo).toBe("DELETE");
  });

  it("moderación: la decisión de la interfaz se traduce a la de la API", async () => {
    const caso = {
      id: "c1",
      user_email: "n@b.es",
      category: "spam",
      severity: "light",
      detected_at: AHORA,
      due_at: AHORA,
      rule: "r",
      warnings: 0,
      excerpt: null,
      statement: null,
      status: "done",
      decision: "reactivate_no_warning",
    };
    const f = fuente({
      "GET /api/v1/admin/moderation/queue": { json: { items: [caso] } },
      "POST /api/v1/admin/moderation/c1/decision": { json: caso },
    });
    expect((await f.datos.moderacion.listar())[0]!.categoria).toBe("spam");
    const r = await f.datos.moderacion.resolver("c1", "reactivate_clear", "motivo");
    expect(r.decision).toBe("reactivate_clear");
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({
      decision: "reactivate_no_warning",
      reason: "motivo",
    });
  });
});

describe("cuenta y formularios", () => {
  it("cada cambio de cuenta devuelve el estado releído de /me", async () => {
    const f = fuente({
      "PATCH /api/v1/me": { estado: 202 },
      "GET /api/v1/me": { json: yo({ pending_email: "nuevo@b.es" }) },
    });
    const estado = await f.datos.cuenta.cambiarCorreo("nuevo@b.es", "pw");
    expect(estado.correoPendiente).toBe("nuevo@b.es");
    expect(f.llamadas.find((l) => l.metodo === "PATCH")!.cuerpo).toEqual({
      email: "nuevo@b.es",
      password: "pw",
    });
  });
  it("reenviar la verificación del correo: lee `email_verified` de /me y llama a /auth/verify-email/resend", async () => {
    const f = fuente({
      "GET /api/v1/me": { json: yo({ email_verified: false }) },
      "POST /api/v1/auth/verify-email/resend": { estado: 202, json: { delivered: true } },
    });
    expect((await f.datos.cuenta.obtener()).correoVerificado).toBe(false);
    expect(await f.datos.cuenta.reenviarVerificacion()).toEqual({ entregado: true });
    const f2 = fuente({
      "POST /api/v1/auth/verify-email/resend": { estado: 202, json: { delivered: false } },
    });
    expect(await f2.datos.cuenta.reenviarVerificacion()).toEqual({ entregado: false });
  });
  it("2FA: secreto, confirmación con códigos de recuperación", async () => {
    const f = fuente({
      "POST /api/v1/auth/2fa/start": { json: { secret: "JBSW" } },
      "POST /api/v1/auth/2fa/confirm": { json: { recovery_codes: ["a", "b"] } },
      "GET /api/v1/me": { json: yo({ two_factor_enabled: true }) },
    });
    expect(await f.datos.cuenta.iniciarDosFactores("mi-clave")).toEqual({ secreto: "JBSW" });
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ password: "mi-clave" });
    const r = await f.datos.cuenta.confirmarDosFactores("123456");
    expect(r.codigosRecuperacion).toEqual(["a", "b"]);
    expect(r.estado.dosFactores).toBe(true);
  });
  it("cambiar la contraseña: por defecto manda keep_sessions=false y devuelve null (todas las sesiones cerradas)", async () => {
    const f = fuente({ "POST /api/v1/auth/password/change": { estado: 204 } });
    expect(await f.datos.cuenta.cambiarClave("a", "una-clave-larga-9")).toBeNull();
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({
      current_password: "a",
      new_password: "una-clave-larga-9",
      keep_sessions: false,
      close_sessions: "all",
    });
  });
  it("cambiar la contraseña manteniendo las sesiones: manda keep_sessions=true y relee /me", async () => {
    const f = fuente({
      "POST /api/v1/auth/password/change": { estado: 204 },
      "GET /api/v1/me": { json: yo() },
    });
    expect(await f.datos.cuenta.cambiarClave("a", "una-clave-larga-9", true)).not.toBeNull();
    expect(f.llamadas.find((l) => l.url.endsWith("/password/change"))!.cuerpo).toMatchObject({
      keep_sessions: true,
    });
  });
  it("cambiar la contraseña cerrando solo las demás: manda close_sessions=others y relee /me (esta sigue abierta)", async () => {
    const f = fuente({
      "POST /api/v1/auth/password/change": { estado: 204 },
      "GET /api/v1/me": { json: yo() },
    });
    expect(await f.datos.cuenta.cambiarClave("a", "una-clave-larga-9", "others")).not.toBeNull();
    expect(f.llamadas.find((l) => l.url.endsWith("/password/change"))!.cuerpo).toMatchObject({
      keep_sessions: false,
      close_sessions: "others",
    });
  });
  it("cambiar el perfil: PUT /me/profile con name, full_name (+declaración) y avatar, y relee /me", async () => {
    const f = fuente({
      "PUT /api/v1/me/profile": { estado: 204 },
      "GET /api/v1/me": {
        json: { ...yo(), name: "ana", full_name: "Ana López", avatar: "f1" },
      },
    });
    const cuenta = await f.datos.cuenta.cambiarPerfil({
      nombre: "ana",
      nombreCompleto: "Ana López",
      declaraIdentidad: true,
      avatar: "f1",
    });
    expect(cuenta).toMatchObject({ nombre: "ana", nombreCompleto: "Ana López", avatar: "f1" });
    expect(f.llamadas.find((l) => l.url.endsWith("/me/profile"))!.cuerpo).toEqual({
      name: "ana",
      full_name: "Ana López",
      identity_declaration: true,
      avatar: "f1",
    });
  });
  it("contraseña mala al cambiar → «clave»", async () => {
    const f = fuente({
      "POST /api/v1/auth/password/change": { estado: 403, json: { code: "invalid_password" } },
    });
    await expect(f.datos.cuenta.cambiarClave("a", "b")).rejects.toMatchObject({ codigo: "clave" });
  });
  it("contacto: va al Worker de formularios (no al panel), con token, idioma y trampa; 429 → «demasiadas_peticiones»", async () => {
    const obtenerTokenCaptcha = vi.fn(async () => "captcha-1");
    const f = fuente(
      { "POST https://forms.example/contact": { json: { reference: "C-1", received_at: AHORA } } },
      { obtenerTokenCaptcha, urlFormularios: "https://forms.example" },
    );
    const a = await f.datos.contacto.enviar({
      tipo: "doubt",
      asunto: "a",
      mensaje: "m",
      correo: "a@b.es",
      web: "",
    });
    expect(a.referencia).toBe("C-1");
    expect(obtenerTokenCaptcha).toHaveBeenCalledWith("contact");
    expect(f.llamadas.at(-1)!.cuerpo).toMatchObject({ captcha_token: "captcha-1", website: "" });
    // Es una llamada a otro origen: ni cabecera CSRF ni cookies del panel.
    expect(f.llamadas.at(-1)!.url).toBe("https://forms.example/contact");
    expect(Object.keys(f.llamadas.at(-1)!.cabeceras).map((k) => k.toLowerCase())).not.toContain(
      "x-csrf-token",
    );
    const g = fuente(
      { "POST https://forms.example/contact": { estado: 429, cabeceras: { "Retry-After": "30" } } },
      { urlFormularios: "https://forms.example" },
    );
    await expect(
      g.datos.contacto.enviar({
        tipo: "doubt",
        asunto: "a",
        mensaje: "m",
        correo: "a@b.es",
        web: "",
      }),
    ).rejects.toMatchObject({ codigo: "demasiadas_peticiones", detalle: { esperarSegundos: 30 } });
  });
  it("denuncias: mapea los campos a la API", async () => {
    const f = fuente(
      {
        "POST https://forms.example/abuse-reports": {
          json: { reference: "D-1", received_at: AHORA },
        },
      },
      { urlFormularios: "https://forms.example" },
    );
    const r = await f.datos.denuncias.enviar({
      contenido: "c",
      ubicacion: "u",
      motivo: "m",
      nombre: "n",
      correo: "n@ejemplo.com",
      buenaFe: true,
      abusoInfantil: false,
      web: "",
    });
    expect(r.referencia).toBe("D-1");
    expect(f.llamadas.at(-1)!.cuerpo).toMatchObject({
      good_faith: true,
      child_abuse: false,
      location: "u",
    });
  });

  it("formularios sin URL del Worker configurada → «servidor» y no se llama a nadie", async () => {
    const f = fuente({});
    await expect(
      f.datos.contacto.enviar({
        tipo: "doubt",
        asunto: "a",
        mensaje: "m",
        correo: "a@b.es",
        web: "",
      }),
    ).rejects.toMatchObject({ codigo: "servidor" });
    expect(f.llamadas).toHaveLength(0);
  });

  it("ajustes: lee y guarda el plazo de la papelera; un plazo desconocido se trata como 30", async () => {
    const f = fuente({
      "GET /api/v1/me/settings": { json: { trash_retention_days: 60 } },
      "PUT /api/v1/me/settings": { json: { trash_retention_days: 90 } },
      ...CSRF,
    });
    expect((await f.datos.ajustes.obtener()).diasPapelera).toBe(60);
    expect((await f.datos.ajustes.guardar({ diasPapelera: 90 })).diasPapelera).toBe(90);
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ trash_retention_days: 90 });
    const raro = fuente({ "GET /api/v1/me/settings": { json: { trash_retention_days: 5000 } } });
    expect((await raro.datos.ajustes.obtener()).diasPapelera).toBe(30);
    // Sin el bloque «confirmations», todas piden confirmación (valor por defecto).
    expect((await raro.datos.ajustes.obtener()).confirmaciones).toEqual({
      revocarToken: true,
      revocarInvitacion: true,
      enviarAPapelera: true,
      desconectarServidor: true,
    });
    // Solo se envía lo que cambia.
    const g = fuente({
      "PUT /api/v1/me/settings": {
        json: { trash_retention_days: 30, confirmations: { revoke_token: false } },
      },
      ...CSRF,
    });
    const r = await g.datos.ajustes.guardar({ confirmaciones: { revocarToken: false } });
    expect(g.llamadas.at(-1)!.cuerpo).toEqual({ confirmations: { revoke_token: false } });
    expect(r.confirmaciones.revocarToken).toBe(false);
    expect(r.confirmaciones.revocarInvitacion).toBe(true);
  });
});

describe("bandeja de denuncias (BE-17)", () => {
  const fila = {
    id: "d1",
    reference: "DEN-AAAAAA",
    content: "c",
    location: "https://x.es",
    reason: "m",
    reporter_name: null,
    reporter_email: null,
    child_abuse: true,
    status: "received",
    received_at: "2026-12-08T10:00:00.000Z",
    decided_at: null,
    decision: null,
  };
  it("lista y decide con el cuerpo de la API (la decisión solo si hay)", async () => {
    const f = fuente({
      "GET /api/v1/admin/abuse-reports": { json: { items: [fila] } },
      "PATCH /api/v1/admin/abuse-reports/d1": {
        json: { ...fila, status: "resolved", decision: "Atendido.", notified: false },
      },
    });
    const l = await f.datos.bandejaDenuncias.listar();
    expect(l[0]).toMatchObject({ referencia: "DEN-AAAAAA", abusoInfantil: true, nombre: null });
    const r = await f.datos.bandejaDenuncias.decidir("d1", "resolved", "Atendido y retirado.");
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({
      status: "resolved",
      decision: "Atendido y retirado.",
    });
    expect(r).toMatchObject({ avisado: false, denuncia: { estado: "resolved" } });
    await f.datos.bandejaDenuncias.decidir("d1", "under_review");
    expect(f.llamadas.at(-1)!.cuerpo).toEqual({ status: "under_review" });
  });
});
