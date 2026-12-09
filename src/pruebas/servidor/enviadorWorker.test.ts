import { describe, expect, it } from "vitest";
import type { MensajeCorreo } from "../../servidor/correo/enviador";
import { EnviadorWorker, firmar, validarUrlWorker } from "../../servidor/correo/enviadorWorker";

const SECRETO = "s".repeat(32);
const URL_BASE = "https://avisos.ejemplo.workers.dev";
const MENSAJE: MensajeCorreo = {
  para: "ana@dominio.es",
  asunto: "Tu invitación a JHesclusa",
  texto: "Abre este enlace: https://jhesclusa.example/register?i=TOKEN-SECRETO",
  tipo: "invitation",
  idioma: "es",
};

interface Llamada {
  url: string;
  init: RequestInit;
}
/** `fetch` de mentira que contesta lo que se le diga, en orden, y apunta cada llamada. */
function servidorFalso(...respuestas: (() => Response | Error)[]) {
  const llamadas: Llamada[] = [];
  const peticion = ((url: string, init: RequestInit) => {
    llamadas.push({ url, init });
    const r = respuestas[Math.min(llamadas.length - 1, respuestas.length - 1)]!();
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
  }) as unknown as typeof fetch;
  return { peticion, llamadas };
}
/** Fábrica: cada llamada recibe una respuesta NUEVA (una respuesta solo se puede leer una vez). */
const json = (estado: number, cuerpo: unknown) => () =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { "content-type": "application/json" },
  });

function enviador(
  peticion: typeof fetch,
  extra: Partial<ConstructorParameters<typeof EnviadorWorker>[0]> = {},
) {
  const eventos: Record<string, string | number | boolean>[] = [];
  const pausas: number[] = [];
  const e = new EnviadorWorker({
    urlBase: URL_BASE,
    secreto: SECRETO,
    peticion,
    ahora: () => 1_800_000_000_000,
    pausar: (ms) => {
      pausas.push(ms);
      return Promise.resolve();
    },
    registrar: (ev) => eventos.push(ev),
    ...extra,
  });
  return { e, eventos, pausas };
}
const cabecera = (l: Llamada, nombre: string) => (l.init.headers as Record<string, string>)[nombre];

describe("contrato de firma con el Worker de avisos", () => {
  it("coincide con el vector de pruebas compartido (el mismo está en Worker-avisos-jhesclusa/tests/firma.test.ts)", () => {
    expect(firmar(SECRETO, "1800000000", Buffer.from('{"to":"a@b.es"}'))).toBe(
      "v1=ea452f1478363720f07b8c9636a4cf0a16951225932083f386560b1ccf18c35c",
    );
  });
});

describe("EnviadorWorker", () => {
  it("manda el mensaje firmado a /v1/send con el formato del contrato y devuelve entregado con 202", async () => {
    const { peticion, llamadas } = servidorFalso(json(202, { id: "brevo-1" }));
    const { e } = enviador(peticion);
    expect(await e.enviar(MENSAJE)).toEqual({ entregado: true });
    expect(llamadas).toHaveLength(1);
    const l = llamadas[0]!;
    expect(l.url).toBe(`${URL_BASE}/v1/send`);
    expect(l.init.method).toBe("POST");
    expect(l.init.redirect).toBe("error");
    const cuerpo = Buffer.from(l.init.body as Uint8Array);
    expect(JSON.parse(cuerpo.toString())).toEqual({
      to: "ana@dominio.es",
      subject: "Tu invitación a JHesclusa",
      text: MENSAJE.texto,
      lang: "es",
      kind: "invitation",
    });
    expect(cabecera(l, "x-jh-timestamp")).toBe("1800000000");
    expect(cabecera(l, "x-jh-key-id")).toBe("current");
    expect(cabecera(l, "x-jh-signature")).toBe(firmar(SECRETO, "1800000000", cuerpo));
    expect(cabecera(l, "idempotency-key")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("si el mensaje trae HTML, va en el cuerpo firmado como `html`; sin HTML, el campo no existe", async () => {
    const { peticion, llamadas } = servidorFalso(json(202, { id: "x" }));
    const { e } = enviador(peticion);
    await e.enviar({ ...MENSAJE, html: "<p>Hola</p>" });
    await e.enviar(MENSAJE);
    const [con, sin] = llamadas.map(
      (l) =>
        JSON.parse(Buffer.from(l.init.body as Uint8Array).toString()) as Record<string, unknown>,
    );
    expect(con).toMatchObject({ html: "<p>Hola</p>", text: MENSAJE.texto });
    expect(sin).not.toHaveProperty("html");
  });

  it("200 (duplicado) también cuenta como entregado; el idioma por defecto es es", async () => {
    const { peticion, llamadas } = servidorFalso(json(200, { id: "x", duplicate: true }));
    const { e } = enviador(peticion);
    const sinIdioma: MensajeCorreo = { ...MENSAJE };
    delete sinIdioma.idioma;
    expect(await e.enviar(sinIdioma)).toEqual({ entregado: true });
    expect(JSON.parse(Buffer.from(llamadas[0]!.init.body as Uint8Array).toString()).lang).toBe(
      "es",
    );
  });

  it("usa la clave `next` durante una rotación", async () => {
    const { peticion, llamadas } = servidorFalso(json(202, { id: "x" }));
    await enviador(peticion, { idClave: "next" }).e.enviar(MENSAJE);
    expect(cabecera(llamadas[0]!, "x-jh-key-id")).toBe("next");
  });

  it("502 con retryable: un reintento con la MISMA Idempotency-Key y una pausa", async () => {
    const { peticion, llamadas } = servidorFalso(
      json(502, { error: "provider_error", retryable: true }),
      json(202, { id: "x" }),
    );
    const { e, pausas } = enviador(peticion);
    expect(await e.enviar(MENSAJE)).toEqual({ entregado: true });
    expect(llamadas).toHaveLength(2);
    expect(cabecera(llamadas[0]!, "idempotency-key")).toBe(
      cabecera(llamadas[1]!, "idempotency-key"),
    );
    expect(pausas).toEqual([1000]);
  });

  it("fallo de red: se reintenta una vez; si vuelve a fallar, entregado: false (sin lanzar)", async () => {
    const { peticion, llamadas } = servidorFalso(() => new TypeError("red caída"));
    const { e } = enviador(peticion);
    expect(await e.enviar(MENSAJE)).toEqual({ entregado: false });
    expect(llamadas).toHaveLength(2); // nunca más de dos intentos
  });

  it("no reintenta cuando podría duplicarse o no serviría: 502 incierto, 409, 429, 503, 401, 422", async () => {
    for (const r of [
      json(502, { error: "provider_error", uncertain: true }),
      json(502, { error: "provider_error", retryable: false }),
      json(409, { error: "in_progress" }),
      json(429, { error: "rate_limited" }),
      json(503, { error: "daily_cap" }),
      json(401, { error: "bad_signature" }),
      json(422, { error: "validation_failed" }),
      () => new Response("no es json", { status: 500 }),
    ]) {
      const { peticion, llamadas } = servidorFalso(r);
      expect(await enviador(peticion).e.enviar(MENSAJE)).toEqual({ entregado: false });
      expect(llamadas).toHaveLength(1);
    }
  });

  it("cada correo lleva su propia Idempotency-Key", async () => {
    const { peticion, llamadas } = servidorFalso(json(202, { id: "x" }));
    const { e } = enviador(peticion);
    await e.enviar(MENSAJE);
    await e.enviar(MENSAJE);
    expect(cabecera(llamadas[0]!, "idempotency-key")).not.toBe(
      cabecera(llamadas[1]!, "idempotency-key"),
    );
  });

  it("el registro nunca contiene el texto, el asunto, la dirección ni el secreto", async () => {
    const { peticion } = servidorFalso(
      json(409, { error: "in_progress" }),
      () => new TypeError("ana@dominio.es"),
    );
    const { e, eventos } = enviador(peticion);
    await e.enviar(MENSAJE);
    await e.enviar(MENSAJE);
    const registro = JSON.stringify(eventos);
    expect(eventos.length).toBeGreaterThan(0);
    for (const prohibido of ["ana@dominio.es", "TOKEN-SECRETO", "invitación", SECRETO]) {
      expect(registro).not.toContain(prohibido);
    }
  });
});

describe("configuración del enviador", () => {
  it("exige https (http solo en localhost) y rechaza credenciales en la URL", () => {
    expect(() => validarUrlWorker("https://avisos.ejemplo.workers.dev")).not.toThrow();
    expect(() => validarUrlWorker("http://localhost:8787")).not.toThrow();
    expect(() => validarUrlWorker("http://127.0.0.1:8787")).not.toThrow();
    expect(() => validarUrlWorker("http://avisos.ejemplo.workers.dev")).toThrow();
    expect(() => validarUrlWorker("https://usuario:clave@avisos.ejemplo.dev")).toThrow();
    expect(() => validarUrlWorker("no-es-una-url")).toThrow();
  });

  it("rechaza un secreto de menos de 32 caracteres", () => {
    expect(() => new EnviadorWorker({ urlBase: URL_BASE, secreto: "corto" })).toThrow();
  });

  it("solo usa el origen de la URL (ignora ruta y parámetros que se hayan puesto de más)", async () => {
    const { peticion, llamadas } = servidorFalso(json(202, { id: "x" }));
    await enviador(peticion, { urlBase: `${URL_BASE}/otra/ruta?x=1` }).e.enviar(MENSAJE);
    expect(llamadas[0]!.url).toBe(`${URL_BASE}/v1/send`);
  });
});
