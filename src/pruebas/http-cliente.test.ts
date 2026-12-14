// Cliente HTTP: cabeceras, CSRF, errores de red, cuerpo inválido y traducción de estados.
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ErrorFuente } from "@/datos/errores";
import { ClienteApi } from "@/datos/http/cliente";
import { crearFetchFalso } from "./ayudas/fetchFalso";

const Cosa = z.object({ id: z.string() });
const OK = { json: { id: "a" } };

async function fallo(p: Promise<unknown>): Promise<ErrorFuente> {
  try {
    await p;
  } catch (e) {
    return e as ErrorFuente;
  }
  throw new Error("Debía fallar");
}

describe("ClienteApi", () => {
  it("GET: manda Accept y cookie de mismo origen, sin CSRF ni cuerpo", async () => {
    const f = crearFetchFalso({ "GET /api/v1/cosa": OK });
    const r = await new ClienteApi({ fetch: f.fetch }).pedir({
      metodo: "GET",
      ruta: "/api/v1/cosa",
      consulta: { limit: 10, cursor: undefined },
      esquema: Cosa,
    });
    expect(r).toEqual({ id: "a" });
    expect(f.llamadas).toHaveLength(1);
    expect(f.llamadas[0]!.url).toBe("/api/v1/cosa?limit=10");
    expect(f.llamadas[0]!.cabeceras["X-CSRF-Token"]).toBeUndefined();
    expect(f.llamadas[0]!.cabeceras["Accept"]).toBe("application/json");
  });

  it("escritura: pide el CSRF una vez, lo reutiliza y añade If-Match e Idempotency-Key", async () => {
    const f = crearFetchFalso({
      "GET /api/v1/csrf": { json: { token: "T1" } },
      "POST /api/v1/cosa": OK,
    });
    const c = new ClienteApi({ fetch: f.fetch });
    await c.pedir({
      metodo: "POST",
      ruta: "/api/v1/cosa",
      cuerpo: { x: 1 },
      version: 3,
      idempotente: true,
      esquema: Cosa,
    });
    await c.pedir({ metodo: "POST", ruta: "/api/v1/cosa", cuerpo: {}, esquema: Cosa });
    const posts = f.llamadas.filter((l) => l.metodo === "POST");
    expect(f.llamadas.filter((l) => l.url === "/api/v1/csrf")).toHaveLength(1);
    expect(posts[0]!.cabeceras["X-CSRF-Token"]).toBe("T1");
    expect(posts[0]!.cabeceras["If-Match"]).toBe('"3"');
    expect(posts[0]!.cabeceras["Idempotency-Key"]).toMatch(/[0-9a-f-]{36}/);
    expect(posts[0]!.cuerpo).toEqual({ x: 1 });
    expect(posts[1]!.cabeceras["Idempotency-Key"]).toBeUndefined();
  });

  it("un CSRF caducado se renueva y se reintenta UNA vez", async () => {
    let n = 0;
    const f = crearFetchFalso({
      "GET /api/v1/csrf": () => ({ json: { token: `T${++n}` } }),
      "POST /api/v1/cosa": [{ estado: 403, json: { code: "csrf_invalid" } }, OK],
    });
    const r = await new ClienteApi({ fetch: f.fetch }).pedir({
      metodo: "POST",
      ruta: "/api/v1/cosa",
      cuerpo: {},
      esquema: Cosa,
    });
    expect(r).toEqual({ id: "a" });
    const posts = f.llamadas.filter((l) => l.metodo === "POST");
    expect(posts.map((p) => p.cabeceras["X-CSRF-Token"])).toEqual(["T1", "T2"]);
  });

  it("si el CSRF vuelve a fallar tras renovarlo, error «prohibido» (sin bucle)", async () => {
    const f = crearFetchFalso({
      "GET /api/v1/csrf": { json: { token: "T" } },
      "POST /api/v1/cosa": { estado: 403, json: { code: "csrf_invalid" } },
    });
    const e = await fallo(
      new ClienteApi({ fetch: f.fetch }).pedir({
        metodo: "POST",
        ruta: "/api/v1/cosa",
        cuerpo: {},
        esquema: null,
      }),
    );
    expect(e.codigo).toBe("prohibido");
    expect(f.llamadas.filter((l) => l.metodo === "POST")).toHaveLength(2);
  });

  it.each([
    [401, "no_autenticado"],
    [403, "prohibido"],
    [404, "no_existe"],
    [412, "version"],
    [422, "validacion"],
    [429, "demasiadas_peticiones"],
    [500, "servidor"],
  ])("estado %i → %s", async (estado, codigo) => {
    const f = crearFetchFalso({
      "GET /api/v1/cosa": { estado, cabeceras: { "Retry-After": "5" } },
    });
    const e = await fallo(
      new ClienteApi({ fetch: f.fetch }).pedir({
        metodo: "GET",
        ruta: "/api/v1/cosa",
        esquema: Cosa,
      }),
    );
    expect(e).toBeInstanceOf(ErrorFuente);
    expect(e.codigo).toBe(codigo);
    if (estado === 429) expect(e.detalle.esperarSegundos).toBe(5);
  });

  it("un 412 con la versión actual la traslada", async () => {
    const f = crearFetchFalso({
      "POST /api/v1/cosa": { estado: 412, json: { code: "version_conflict", current_version: 9 } },
      "GET /api/v1/csrf": { json: { token: "T" } },
    });
    const e = await fallo(
      new ClienteApi({ fetch: f.fetch }).pedir({
        metodo: "POST",
        ruta: "/api/v1/cosa",
        cuerpo: {},
        version: 1,
        esquema: Cosa,
      }),
    );
    expect(e.codigo).toBe("version");
    expect(e.detalle.versionActual).toBe(9);
  });

  it("sin conexión → «red»", async () => {
    const f = crearFetchFalso({ "GET /api/v1/cosa": new Error("fallo de red") });
    const e = await fallo(
      new ClienteApi({ fetch: f.fetch }).pedir({
        metodo: "GET",
        ruta: "/api/v1/cosa",
        esquema: Cosa,
      }),
    );
    expect(e.codigo).toBe("red");
  });

  it("una respuesta que no cumple el esquema → «respuesta_invalida» (no se pinta)", async () => {
    const f = crearFetchFalso({ "GET /api/v1/cosa": { json: { id: 5 } } });
    const e = await fallo(
      new ClienteApi({ fetch: f.fetch }).pedir({
        metodo: "GET",
        ruta: "/api/v1/cosa",
        esquema: Cosa,
      }),
    );
    expect(e.codigo).toBe("respuesta_invalida");
  });

  it("un 200 sin JSON cuando se esperaba cuerpo → «respuesta_invalida»", async () => {
    const f = crearFetchFalso({ "GET /api/v1/cosa": { estado: 200 } });
    const e = await fallo(
      new ClienteApi({ fetch: f.fetch }).pedir({
        metodo: "GET",
        ruta: "/api/v1/cosa",
        esquema: Cosa,
      }),
    );
    expect(e.codigo).toBe("respuesta_invalida");
  });

  it("avisa de los errores finales al manejador global", async () => {
    const global = vi.fn();
    const f = crearFetchFalso({ "GET /api/v1/cosa": { estado: 401 } });
    await fallo(
      new ClienteApi({ fetch: f.fetch, alErrorGlobal: global }).pedir({
        metodo: "GET",
        ruta: "/api/v1/cosa",
        esquema: Cosa,
      }),
    );
    expect(global).toHaveBeenCalledTimes(1);
    expect(global.mock.calls[0]![0].codigo).toBe("no_autenticado");
  });

  describe("sesión de Access caducada en rutas de administración", () => {
    const pedirAdmin = (fetchFn: typeof fetch, ruta = "/api/v1/admin/external-servers") =>
      new ClienteApi({ fetch: fetchFn }).pedir({ metodo: "GET", ruta, esquema: Cosa });

    it("si falla la llamada a /admin pero el servidor responde a una ruta normal → «acceso_caducado»", async () => {
      const llamadas: string[] = [];
      const f = (async (url: string) => {
        llamadas.push(url);
        if (url.startsWith("/api/v1/admin/")) throw new TypeError("Failed to fetch");
        return new Response(null, { status: 401 });
      }) as unknown as typeof fetch;
      expect((await fallo(pedirAdmin(f))).codigo).toBe("acceso_caducado");
      expect(llamadas).toEqual(["/api/v1/admin/external-servers", "/api/v1/me"]);
    });

    it("si tampoco responde la ruta normal, es de verdad una caída de red → «red»", async () => {
      const f = (async () => {
        throw new TypeError("Failed to fetch");
      }) as unknown as typeof fetch;
      expect((await fallo(pedirAdmin(f))).codigo).toBe("red");
    });

    it("fuera de /admin un fallo de red sigue siendo «red» y no pregunta nada más", async () => {
      const llamadas: string[] = [];
      const f = (async (url: string) => {
        llamadas.push(url);
        throw new TypeError("Failed to fetch");
      }) as unknown as typeof fetch;
      expect((await fallo(pedirAdmin(f, "/api/v1/cosa"))).codigo).toBe("red");
      expect(llamadas).toEqual(["/api/v1/cosa"]);
    });
  });
});
