// @vitest-environment node
// API de acceso y cuenta (`/api/v1`): CSRF, login, 2FA, sesiones, contraseña y ajustes — y que sus
// respuestas CUMPLEN el contrato que valida el frontend.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EsquemaAjustes,
  EsquemaConfirmar2FA,
  EsquemaCsrf,
  EsquemaInicio2FA,
  EsquemaYo,
} from "@/datos/http/esquemas";
import { auditoria, session } from "@/servidor/bd/esquema";
import { manejar } from "@/servidor/http/enrutador";
import { ErrorHttp } from "@/servidor/http/errores";
import { RUTAS } from "@/servidor/http/rutas";
import { codigoTotp } from "./ayudasAuth";
import {
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
  type Reloj,
} from "./ayudasHttp";
import type { Servidor } from "@/servidor/http/contexto";
import type { Bd } from "@/servidor/bd/tipos";

let srv: Servidor;
let bd: Bd;
let reloj: Reloj;
let cerrar: () => Promise<void>;
beforeEach(async () => ({ srv, bd, reloj, cerrar } = await crearServidorPrueba()));
afterEach(() => cerrar());

const credenciales = { email: CORREO_TITULAR, password: CLAVE_PRUEBA };

/** Entra como el titular y devuelve el cliente con sesión abierta. */
async function entrar(): Promise<ClientePrueba> {
  const c = new ClientePrueba(srv);
  const r = await c.pedir("POST /auth/login", credenciales);
  expect(r.status).toBe(200);
  return c;
}

/** Activa el 2FA del titular y devuelve su secreto y los códigos de recuperación. */
async function activar2FA(c: ClientePrueba) {
  const inicio = await c.pedir("POST /auth/2fa/start", { password: CLAVE_PRUEBA });
  const secreto = inicio.cuerpo.secret as string;
  const fin = await c.pedir("POST /auth/2fa/confirm", { code: codigoTotp(secreto) });
  return { secreto, codigos: fin.cuerpo.recovery_codes as string[] };
}

describe("CSRF y origen", () => {
  it("GET /csrf entrega un token válido y una cookie HttpOnly", async () => {
    const c = new ClientePrueba(srv);
    const r = await c.pedir("GET /csrf");
    expect(() => EsquemaCsrf.parse(r.cuerpo)).not.toThrow();
    expect(r.cabeceras.getSetCookie().join("\n")).toMatch(/jah-csrf=.*HttpOnly/i);
    expect(r.cabeceras.get("cache-control")).toBe("no-store");
  });

  it("una acción que modifica sin token CSRF, con token falso o desde otro origen se RECHAZA", async () => {
    const c = new ClientePrueba(srv);
    await c.pedir("GET /csrf");
    for (const opciones of [
      { sinCsrf: true },
      { origen: "https://malo.ejemplo.org" },
      { origen: null },
    ]) {
      const r = await c.pedir("POST /auth/login", credenciales, opciones);
      expect(r.status, JSON.stringify(opciones)).toBe(403);
      expect(r.cuerpo.code).toBe("csrf_invalid");
    }
    // Un token inventado tampoco vale.
    const falso = await manejar(
      new Request("http://localhost:3000/api/v1/auth/login", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "x-csrf-token": "inventado",
          cookie: "jah-csrf=otro",
        },
        body: JSON.stringify(credenciales),
      }),
      srv,
      RUTAS["POST /auth/login"],
    );
    expect(falso.status).toBe(403);
  });
});

describe("login", () => {
  it("entra con las credenciales correctas: perfil que cumple el contrato y cookie de sesión HttpOnly", async () => {
    const c = new ClientePrueba(srv);
    const r = await c.pedir("POST /auth/login", credenciales, {
      userAgent: "Mozilla/5.0 (X11; Linux) Chrome/130.0",
    });
    expect(r.status).toBe(200);
    expect(() => EsquemaYo.parse(r.cuerpo)).not.toThrow();
    expect(r.cuerpo).toMatchObject({
      email: CORREO_TITULAR,
      role: "owner",
      two_factor_enabled: false,
    });
    expect(r.cuerpo.sessions[0]).toMatchObject({ device: "Chrome en Linux", current: true });
    expect(
      r.cabeceras.getSetCookie().some((x) => /session_token/.test(x) && /HttpOnly/i.test(x)),
    ).toBe(true);
    // Con la cookie, GET /me devuelve a la misma persona.
    const yo = await c.pedir("GET /me");
    expect(yo.status).toBe(200);
    expect(yo.cuerpo.email).toBe(CORREO_TITULAR);
  });

  it("contraseña mala y correo inexistente dan EXACTAMENTE el mismo error (no revela cuál falla)", async () => {
    const a = await new ClientePrueba(srv).pedir("POST /auth/login", {
      ...credenciales,
      password: "otra-clave-larga-1",
    });
    const b = await new ClientePrueba(srv).pedir("POST /auth/login", {
      email: "nadie@ejemplo.com",
      password: CLAVE_PRUEBA,
    });
    for (const r of [a, b]) {
      expect(r.status).toBe(401);
      expect(r.cuerpo).toMatchObject({
        code: "invalid_credentials",
        status: 401,
        type: "about:blank",
      });
      expect(r.cuerpo.request_id).toMatch(/^[0-9a-f-]{36}$/);
      expect(r.cabeceras.get("content-type")).toBe("application/problem+json");
    }
  });

  it("sin sesión, /me contesta 401 unauthenticated; cerrar sesión la invalida", async () => {
    expect((await new ClientePrueba(srv).pedir("GET /me")).cuerpo.code).toBe("unauthenticated");
    const c = await entrar();
    expect((await c.pedir("POST /auth/logout")).status).toBe(204);
    expect((await c.pedir("GET /me")).status).toBe(401);
  });

  it("un cuerpo mal formado da 422 validation_failed con el campo", async () => {
    const r = await new ClientePrueba(srv).pedir("POST /auth/login", {
      email: "no-es-correo",
      password: "",
    });
    expect(r.status).toBe(422);
    expect(r.cuerpo.code).toBe("validation_failed");
    expect(r.cuerpo.errors.map((e: { field: string }) => e.field).sort()).toEqual([
      "email",
      "password",
    ]);
  });
});

describe("límite de intentos", () => {
  it("tras 5 fallos seguidos bloquea la cuenta (429 + Retry-After) incluso con la contraseña correcta, y se libera con el tiempo", async () => {
    const c = new ClientePrueba(srv);
    // Los 4 primeros fallos son 401; el 5.º es el que activa el bloqueo y ya responde 429
    // (con el tiempo de espera, para que la pantalla pueda mostrar la cuenta atrás).
    for (let i = 0; i < 5; i++) {
      expect(
        (await c.pedir("POST /auth/login", { ...credenciales, password: "mala-clave-larga-1" }))
          .status,
      ).toBe(i < 4 ? 401 : 429);
    }
    const bloqueado = await c.pedir("POST /auth/login", credenciales);
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.cuerpo.code).toBe("rate_limited");
    expect(Number(bloqueado.cabeceras.get("retry-after"))).toBeGreaterThan(0);
    reloj.avanzarSegundos(61);
    expect((await c.pedir("POST /auth/login", credenciales)).status).toBe(200);
  });

  it("el bloqueo es PROGRESIVO: tras otros 5 fallos dura más", async () => {
    const c = new ClientePrueba(srv);
    const fallar = () =>
      c.pedir("POST /auth/login", { ...credenciales, password: "mala-clave-larga-1" });
    for (let i = 0; i < 5; i++) await fallar();
    reloj.avanzarSegundos(61);
    for (let i = 0; i < 5; i++) await fallar();
    const r = await c.pedir("POST /auth/login", credenciales);
    expect(Number(r.cabeceras.get("retry-after"))).toBeGreaterThan(60);
  });

  it("20 fallos desde una misma IP bloquean esa IP aunque cambie de correo", async () => {
    const c = new ClientePrueba(srv);
    for (let i = 0; i < 20; i++) {
      await c.pedir(
        "POST /auth/login",
        { email: `n${i}@ejemplo.com`, password: "mala-clave-larga-1" },
        { ip: "203.0.113.9" },
      );
    }
    const r = await c.pedir("POST /auth/login", credenciales, { ip: "203.0.113.9" });
    expect(r.status).toBe(429);
    // Otra IP distinta no se ve afectada.
    expect((await c.pedir("POST /auth/login", credenciales, { ip: "203.0.113.10" })).status).toBe(
      200,
    );
  });

  it("un acceso correcto reinicia los fallos de la cuenta", async () => {
    const c = new ClientePrueba(srv);
    for (let i = 0; i < 4; i++)
      await c.pedir("POST /auth/login", { ...credenciales, password: "mala-clave-larga-1" });
    expect((await c.pedir("POST /auth/login", credenciales)).status).toBe(200);
    for (let i = 0; i < 4; i++)
      await c.pedir("POST /auth/login", { ...credenciales, password: "mala-clave-larga-1" });
    expect((await c.pedir("POST /auth/login", credenciales)).status).toBe(200);
  });
});

describe("segundo factor", () => {
  it("activarlo pide la contraseña, confirma con el código de la app y entrega 10 códigos de recuperación", async () => {
    const c = await entrar();
    const mala = await c.pedir("POST /auth/2fa/start", { password: "otra-clave-larga-1" });
    expect([mala.status, mala.cuerpo.code]).toEqual([403, "invalid_password"]);
    const inicio = await c.pedir("POST /auth/2fa/start", { password: CLAVE_PRUEBA });
    expect(() => EsquemaInicio2FA.parse(inicio.cuerpo)).not.toThrow();
    const malo = await c.pedir("POST /auth/2fa/confirm", { code: "000000" });
    expect([malo.status, malo.cuerpo.code]).toEqual([422, "invalid_code"]);
    const fin = await c.pedir("POST /auth/2fa/confirm", { code: codigoTotp(inicio.cuerpo.secret) });
    expect(() => EsquemaConfirmar2FA.parse(fin.cuerpo)).not.toThrow();
    expect(fin.cuerpo.recovery_codes).toHaveLength(10);
    expect((await c.pedir("GET /me")).cuerpo.two_factor_enabled).toBe(true);
  });

  it("con el 2FA activo, el login NO abre sesión: pide el código y el código correcto la abre", async () => {
    const { secreto } = await activar2FA(await entrar());
    const c = new ClientePrueba(srv);
    const paso1 = await c.pedir("POST /auth/login", credenciales);
    expect(paso1.cuerpo).toMatchObject({ two_factor_required: true });
    expect((await c.pedir("GET /me")).status).toBe(401);
    const mal = await c.pedir("POST /auth/login/2fa", { code: "000000" });
    expect([mal.status, mal.cuerpo.code]).toEqual([422, "invalid_code"]);
    const bien = await c.pedir("POST /auth/login/2fa", { code: codigoTotp(secreto) });
    expect(bien.status).toBe(200);
    expect(() => EsquemaYo.parse(bien.cuerpo)).not.toThrow();
    expect((await c.pedir("GET /me")).status).toBe(200);
  });

  it("un código de recuperación abre sesión UNA sola vez", async () => {
    const { codigos } = await activar2FA(await entrar());
    const intento = async (codigo: string) => {
      const c = new ClientePrueba(srv);
      await c.pedir("POST /auth/login", credenciales);
      return c.pedir("POST /auth/login/2fa", { recovery_code: codigo });
    };
    expect((await intento(codigos[0])).status).toBe(200);
    expect((await intento(codigos[0])).status).toBe(422);
  });

  it("el titular NO puede desactivar el 2FA (es obligatorio para administrar)", async () => {
    const c = await entrar();
    await activar2FA(c);
    const r = await c.pedir("POST /auth/2fa/disable", { password: CLAVE_PRUEBA });
    expect([r.status, r.cuerpo.code]).toEqual([403, "two_factor_required"]);
    expect((await c.pedir("GET /me")).cuerpo.two_factor_enabled).toBe(true);
  });
});

describe("contraseña y sesiones", () => {
  it("cambiar la contraseña: exige la actual, una nueva distinta y de 12+ caracteres", async () => {
    const c = await entrar();
    const mala = await c.pedir("POST /auth/password/change", {
      current_password: "no-es-esta-1",
      new_password: "una-clave-nueva-1",
    });
    expect([mala.status, mala.cuerpo.code]).toEqual([403, "invalid_password"]);
    const corta = await c.pedir("POST /auth/password/change", {
      current_password: CLAVE_PRUEBA,
      new_password: "corta",
    });
    expect([corta.status, corta.cuerpo.code]).toEqual([422, "validation_failed"]);
    const igual = await c.pedir("POST /auth/password/change", {
      current_password: CLAVE_PRUEBA,
      new_password: CLAVE_PRUEBA,
    });
    expect(igual.status).toBe(422);
  });

  it("por defecto al cambiarla se cierran TODAS las sesiones (también esta) y la nueva contraseña ya es la válida", async () => {
    const a = await entrar();
    const b = await entrar(); // otro dispositivo
    const r = await a.pedir("POST /auth/password/change", {
      current_password: CLAVE_PRUEBA,
      new_password: "una-clave-nueva-1",
    });
    expect(r.status).toBe(204);
    expect((await a.pedir("GET /me")).status).toBe(401);
    expect((await b.pedir("GET /me")).status).toBe(401);
    expect(await bd.select().from(session)).toEqual([]);
    expect((await new ClientePrueba(srv).pedir("POST /auth/login", credenciales)).status).toBe(401);
    expect(
      (
        await new ClientePrueba(srv).pedir("POST /auth/login", {
          email: CORREO_TITULAR,
          password: "una-clave-nueva-1",
        })
      ).status,
    ).toBe(200);
  });

  it("con «mantener mis sesiones» no se cierra ninguna, y queda anotado", async () => {
    const a = await entrar();
    const b = await entrar();
    const r = await a.pedir("POST /auth/password/change", {
      current_password: CLAVE_PRUEBA,
      new_password: "una-clave-nueva-1",
      keep_sessions: true,
    });
    expect(r.status).toBe(204);
    expect((await a.pedir("GET /me")).status).toBe(200);
    expect((await b.pedir("GET /me")).status).toBe(200);
    const acciones = (await bd.select().from(auditoria)).map((f) => f.accion);
    expect(acciones).toContain("password.cambiar_conservando_sesiones");
  });

  it("close_sessions «others»: cierra las demás, esta sigue abierta y queda anotado; los valores raros dan 422", async () => {
    const a = await entrar();
    const b = await entrar();
    const mala = await a.pedir("POST /auth/password/change", {
      current_password: CLAVE_PRUEBA,
      new_password: "una-clave-nueva-1",
      close_sessions: "algunas",
    });
    expect(mala.status).toBe(422);
    const r = await a.pedir("POST /auth/password/change", {
      current_password: CLAVE_PRUEBA,
      new_password: "una-clave-nueva-1",
      close_sessions: "others",
    });
    expect(r.status).toBe(204);
    expect((await a.pedir("GET /me")).status).toBe(200);
    expect((await b.pedir("GET /me")).status).toBe(401);
    expect((await a.pedir("GET /me")).cuerpo.sessions).toHaveLength(1);
    const acciones = (await bd.select().from(auditoria)).map((f) => f.accion);
    expect(acciones).toContain("password.cambiar_cerrando_otras");
  });

  it("close_sessions «none» equivale a keep_sessions y «all» cierra todas", async () => {
    const a = await entrar();
    const b = await entrar();
    await a.pedir("POST /auth/password/change", {
      current_password: CLAVE_PRUEBA,
      new_password: "una-clave-nueva-1",
      close_sessions: "none",
    });
    expect((await b.pedir("GET /me")).status).toBe(200);
    const r = await a.pedir("POST /auth/password/change", {
      current_password: "una-clave-nueva-1",
      new_password: "una-clave-nueva-2",
      close_sessions: "all",
    });
    expect(r.status).toBe(204);
    expect((await a.pedir("GET /me")).status).toBe(401);
    expect((await b.pedir("GET /me")).status).toBe(401);
  });

  it("keep_sessions solo admite verdadero o falso", async () => {
    const c = await entrar();
    const r = await c.pedir("POST /auth/password/change", {
      current_password: CLAVE_PRUEBA,
      new_password: "una-clave-nueva-1",
      keep_sessions: "si",
    });
    expect(r.status).toBe(422);
  });

  it("«cerrar las demás sesiones» deja solo la actual", async () => {
    const a = await entrar();
    const b = await entrar();
    expect((await a.pedir("GET /me")).cuerpo.sessions).toHaveLength(2);
    expect((await a.pedir("POST /auth/logout-others")).status).toBe(204);
    expect((await a.pedir("GET /me")).cuerpo.sessions).toHaveLength(1);
    expect((await b.pedir("GET /me")).status).toBe(401);
  });

  it("cerrar UNA sesión: la de otro dispositivo sí; la actual (409), una ajena o inexistente (404) no", async () => {
    const a = await entrar();
    const b = await entrar();
    const lista = (await a.pedir("GET /me")).cuerpo.sessions as { id: string; current: boolean }[];
    const otra = lista.find((x) => !x.current)!;
    const actual = lista.find((x) => x.current)!;
    const cerrar = (id: string) =>
      a.pedir("DELETE /me/sessions/:id", undefined, { params: { id } });
    expect((await cerrar(actual.id)).status).toBe(409);
    expect((await cerrar("no-existe")).status).toBe(404);
    expect((await cerrar(otra.id)).status).toBe(204);
    expect((await a.pedir("GET /me")).cuerpo.sessions).toHaveLength(1);
    expect((await b.pedir("GET /me")).status).toBe(401);
    expect((await cerrar(otra.id)).status).toBe(404);
  });
});

describe("ajustes", () => {
  it("exigen sesión; por defecto 30 días y todo confirmado; se guardan y cumplen el contrato", async () => {
    expect((await new ClientePrueba(srv).pedir("GET /me/settings")).status).toBe(401);
    const c = await entrar();
    const inicial = await c.pedir("GET /me/settings");
    expect(() => EsquemaAjustes.parse(inicial.cuerpo)).not.toThrow();
    expect(inicial.cuerpo.trash_retention_days).toBe(30);
    const r = await c.pedir("PUT /me/settings", {
      trash_retention_days: 90,
      confirmations: { revoke_token: false },
    });
    expect(r.cuerpo).toEqual({
      trash_retention_days: 90,
      notification_language: null,
      preferences: {
        notices: {
          muted_types: [],
          token_alerts: { instagram: false, gateway: false },
          email_server_down: true,
          email_server_down_servers: null,
          publication_failed_email: "instant",
        },
        display: { time_zone: "Europe/Madrid", time_format: "auto" },
        security: {
          idle_timeout_minutes: null,
          new_device_alert: true,
          password_change_sessions: "all",
        },
        pause: { active: false, until: null },
        appearance: { theme: null, language: null },
        accessibility: {
          reduce_motion: false,
          high_contrast: false,
          text_size: "normal",
          density: "comfortable",
        },
        inbox: {
          sort: "auto",
          initial_tab: "pending_approval",
          remember_server: true,
          favorite_server: null,
        },
        tokens: { gateway_expiry_days: 90, gateway_warn_days: null, instagram_valid_days: 60 },
      },
      confirmations: {
        revoke_token: false,
        revoke_invitation: true,
        trash: true,
        disconnect_server: true,
      },
    });
    expect((await c.pedir("GET /me/settings")).cuerpo).toEqual(r.cuerpo);
  });

  it("rechazan plazos no permitidos y claves desconocidas con 422 y el campo", async () => {
    const c = await entrar();
    const a = await c.pedir("PUT /me/settings", { trash_retention_days: 45 });
    expect([a.status, a.cuerpo.errors[0].field]).toEqual([422, "trash_retention_days"]);
    const b = await c.pedir("PUT /me/settings", {
      confirmations: { eliminar_para_siempre: false },
    });
    expect(b.status).toBe(422);
    // Las preferencias de avisos también se validan por HTTP y señalan el campo.
    const d = await c.pedir("PUT /me/settings", {
      preferences: { notices: { token_alerts: { instagram: "si" } } },
    });
    expect([d.status, d.cuerpo.errors[0].field]).toEqual([
      422,
      "preferences.notices.token_alerts.instagram",
    ]);
    const ok = await c.pedir("PUT /me/settings", {
      preferences: {
        notices: { muted_types: ["server_offline"], token_alerts: { instagram: true } },
      },
    });
    expect(ok.status).toBe(200);
    expect(ok.cuerpo.preferences.notices).toMatchObject({
      muted_types: ["server_offline"],
      token_alerts: { instagram: true, gateway: false },
    });
  });

  it("guardar sin token CSRF se rechaza", async () => {
    const c = await entrar();
    expect(
      (await c.pedir("PUT /me/settings", { trash_retention_days: 7 }, { sinCsrf: true })).status,
    ).toBe(403);
  });
});

describe("auditoría y errores", () => {
  it("el acceso y los cambios de seguridad quedan auditados SIN datos sensibles", async () => {
    await new ClientePrueba(srv).pedir("POST /auth/login", {
      ...credenciales,
      password: "mala-clave-larga-1",
    });
    const c = await entrar();
    await c.pedir("POST /auth/password/change", {
      current_password: CLAVE_PRUEBA,
      new_password: "una-clave-nueva-1",
    });
    const acciones = (await bd.select().from(auditoria)).map((f) => f.accion);
    expect(acciones).toEqual(
      expect.arrayContaining(["acceso.login_fallido", "acceso.login", "password.cambiar"]),
    );
    const todo = JSON.stringify(await bd.select().from(auditoria));
    expect(todo).not.toContain(CLAVE_PRUEBA);
    expect(todo).not.toContain("una-clave-nueva-1");
    expect(todo).not.toContain("mala-clave-larga-1");
  });

  it("un fallo inesperado contesta 500 internal_error genérico, sin detalles ni trazas", async () => {
    const original = console.error;
    console.error = () => undefined;
    try {
      const r = await manejar(new Request("http://localhost:3000/api/v1/x"), srv, async () => {
        throw new Error("clave secreta: abc123 en /ruta/interna");
      });
      expect(r.status).toBe(500);
      const texto = await r.text();
      expect(JSON.parse(texto).code).toBe("internal_error");
      expect(texto).not.toMatch(/abc123|\/ruta\/interna|clave secreta/);
    } finally {
      console.error = original;
    }
  });

  it("los errores esperados conservan su estado y su code", async () => {
    const r = await manejar(new Request("http://localhost:3000/api/v1/x"), srv, async () => {
      throw new ErrorHttp(412, "version_conflict");
    });
    expect([r.status, (await r.json()).code]).toEqual([412, "version_conflict"]);
  });
});

describe("rutas de Next", () => {
  it("cada ruta de la tabla tiene su archivo `route.ts` con el método correcto", () => {
    for (const clave of Object.keys(RUTAS)) {
      const [metodo, ruta] = clave.split(" ");
      // `/servers/:sid/posts` → carpeta `servers/[sid]/posts`
      const archivo = join(
        process.cwd(),
        "src/app/api/v1",
        ruta.replace(/:(\w+)/g, "[$1]"),
        "route.ts",
      );
      expect(existsSync(archivo), archivo).toBe(true);
      expect(readFileSync(archivo, "utf8")).toContain(
        `export const ${metodo} = servir("${clave}")`,
      );
    }
  });
});
