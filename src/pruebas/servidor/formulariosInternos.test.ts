// @vitest-environment node
// Internal entry of the forms: only with the Worker's signature; it stores without duplicating and without IP.
import { createHash, createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, denuncias, mensajesContacto } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { firmaEsperada, RUTA_FORMULARIOS_INTERNA } from "@/servidor/http/firmaFormularios";
import type { Servidor } from "@/servidor/http/contexto";
import { crearServidorPrueba } from "./ayudasHttp";
import { manejar } from "@/servidor/http/enrutador";
import { RUTAS } from "@/servidor/http/rutas";

const ACTUAL = "a".repeat(32);
const SIGUIENTE = "b".repeat(32);

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  srv.firmaFormularios = { actual: ACTUAL, siguiente: null };
});
afterEach(async () => {
  await cerrarBd();
});

const contacto = (extra: Record<string, unknown> = {}) => ({
  channel: "contact",
  reference: "SOP-ABC234",
  received_at: new Date().toISOString(),
  payload: {
    type: "doubt",
    subject: "Hola",
    message: "¿Qué tal?",
    email: "ana@ejemplo.com",
    lang: "es",
  },
  ...extra,
});
const denuncia = (payload: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => ({
  channel: "abuse",
  reference: "DEN-ABC234",
  received_at: new Date().toISOString(),
  payload: {
    content: "algo",
    location: "https://x.example",
    reason: "porque",
    name: "Ana",
    email: "ana@ejemplo.com",
    good_faith: true,
    child_abuse: false,
    ...payload,
  },
  ...extra,
});

interface Opc {
  secreto?: string;
  clave?: string;
  marca?: number;
  firma?: string;
  texto?: string;
  ip?: string;
}
async function enviar(cuerpo: unknown, o: Opc = {}): Promise<Response> {
  const texto = o.texto ?? JSON.stringify(cuerpo);
  const marca = String(o.marca ?? Math.floor(Date.now() / 1000));
  const h = new Headers({
    "content-type": "application/json",
    "x-jh-timestamp": marca,
    "x-jh-key-id": o.clave ?? "current",
    "x-jh-signature": o.firma ?? firmaEsperada(o.secreto ?? ACTUAL, marca, texto),
    ...(o.ip ? { "cf-connecting-ip": o.ip } : {}),
  });
  return manejar(
    new Request("https://panel.test/api/v1/internal/forms", {
      method: "POST",
      headers: h,
      body: texto,
    }),
    srv,
    RUTAS["POST /internal/forms"],
    {},
  );
}

describe("firma", () => {
  it("vector de referencia fijo (el Worker calcula EXACTAMENTE lo mismo)", () => {
    const cuerpo = JSON.stringify({ channel: "contact", reference: "SOP-ABC234" });
    expect(firmaEsperada("s".repeat(32), "1797000000", cuerpo)).toBe(
      "v1=416254a1fd4a51b43589bb5555636cdc2fc38e81c2284011e0b32cfd81b63a61",
    );
    const cadena = `1797000000\nPOST\n${RUTA_FORMULARIOS_INTERNA}\n${createHash("sha256").update(cuerpo).digest("hex")}`;
    expect(createHmac("sha256", "s".repeat(32)).update(cadena).digest("hex")).toBe(
      "416254a1fd4a51b43589bb5555636cdc2fc38e81c2284011e0b32cfd81b63a61",
    );
  });

  it("sin firma, firma mala, secreto distinto, marca vieja o cuerpo alterado → 401 y no guarda nada", async () => {
    const malos: Opc[] = [
      { firma: "" },
      { firma: "v1=00" },
      { secreto: "z".repeat(32) },
      { marca: Math.floor(Date.now() / 1000) - 600 },
      { marca: Math.floor(Date.now() / 1000) + 600 },
      { clave: "next" }, // there is no next secret
      { clave: "otra" },
    ];
    for (const o of malos) expect((await enviar(contacto(), o)).status).toBe(401);
    const alterado = JSON.stringify(contacto());
    const marca = String(Math.floor(Date.now() / 1000));
    const firma = firmaEsperada(ACTUAL, marca, alterado);
    expect(
      (await enviar(null, { texto: alterado.replace("Hola", "Hela"), marca: Number(marca), firma }))
        .status,
    ).toBe(401);
    expect(await bd.select().from(mensajesContacto)).toHaveLength(0);
  });

  it("20 firmas malas desde una IP la bloquean (429), también para una firma buena; otra IP no se ve afectada", async () => {
    for (let i = 0; i < 20; i++)
      expect((await enviar(contacto(), { firma: "v1=00", ip: "203.0.113.9" })).status).toBe(401);
    const r = await enviar(contacto(), { ip: "203.0.113.9" });
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).not.toBeNull();
    expect(await bd.select().from(mensajesContacto)).toHaveLength(0);
    // The legitimate Worker (another IP, no failures) still gets in.
    expect((await enviar(contacto(), { ip: "198.51.100.7" })).status).toBe(201);
  });

  it("durante la rotación acepta las dos claves", async () => {
    srv.firmaFormularios = { actual: ACTUAL, siguiente: SIGUIENTE };
    expect((await enviar(contacto(), { clave: "next", secreto: SIGUIENTE })).status).toBe(201);
    expect((await enviar(contacto({ reference: "SOP-ZZZ234" }), { clave: "current" })).status).toBe(
      201,
    );
  });

  it("sin secreto configurado el punto de entrada está cerrado (503)", async () => {
    srv.firmaFormularios = null;
    expect((await enviar(contacto())).status).toBe(503);
  });
});

describe("guardado", () => {
  it("contacto: lo guarda con su referencia y anota la auditoría SIN texto ni correo", async () => {
    const r = await enviar(contacto());
    expect(r.status).toBe(201);
    const [f] = await bd.select().from(mensajesContacto);
    expect(f).toMatchObject({
      referencia: "SOP-ABC234",
      tipo: "doubt",
      asunto: "Hola",
      correo: "ana@ejemplo.com",
    });
    const log = JSON.stringify(await bd.select().from(auditoria));
    expect(log).toContain("SOP-ABC234");
    expect(log).not.toContain("ana@ejemplo.com");
    expect(log).not.toContain("¿Qué tal?");
  });

  it("es idempotente: repetir la entrega responde 200 duplicate y no duplica", async () => {
    expect((await enviar(contacto())).status).toBe(201);
    const r = await enviar(contacto());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ reference: "SOP-ABC234", duplicate: true });
    expect(await bd.select().from(mensajesContacto)).toHaveLength(1);
    expect(
      (await bd.select().from(auditoria)).filter((a) => a.accion === "formulario.contacto"),
    ).toHaveLength(1);
  });

  it("denuncia: la guarda; la de abuso infantil puede ir sin nombre ni correo", async () => {
    expect((await enviar(denuncia())).status).toBe(201);
    const sin = denuncia({ name: "", email: "", child_abuse: true }, { reference: "DEN-XYZ234" });
    expect((await enviar(sin)).status).toBe(201);
    const filas = await bd.select().from(denuncias);
    expect(filas).toHaveLength(2);
    const infantil = filas.find((f) => f.referencia === "DEN-XYZ234")!;
    expect(infantil).toMatchObject({
      abusoInfantil: true,
      nombre: null,
      correo: null,
      buenaFe: true,
    });
  });

  it("revalida: referencia que no encaja con el canal, campos de más, buena fe falsa, falta identidad, fecha absurda", async () => {
    const malos: unknown[] = [
      contacto({ reference: "DEN-ABC234" }),
      contacto({ extra: 1 }),
      { ...contacto(), payload: { ...contacto().payload, website: "x" } },
      denuncia({ good_faith: false }),
      denuncia({ name: "", email: "" }),
      contacto({ received_at: "2020-01-01T00:00:00.000Z" }),
      contacto({ received_at: "no es fecha" }),
      { ...contacto(), payload: { ...contacto().payload, subject: "a\nb" } },
    ];
    for (const m of malos) expect((await enviar(m)).status).toBe(422);
    expect(await bd.select().from(mensajesContacto)).toHaveLength(0);
    expect(await bd.select().from(denuncias)).toHaveLength(0);
  });

  it("rechaza cuerpos enormes (413) y JSON roto (422), ya firmados", async () => {
    expect((await enviar(null, { texto: "x".repeat(33 * 1024) })).status).toBe(413);
    expect((await enviar(null, { texto: "{roto" })).status).toBe(422);
  });

  it("no guarda nada en la tabla del otro canal", async () => {
    await enviar(contacto());
    expect(await bd.select().from(denuncias)).toHaveLength(0);
    expect(
      await bd.select().from(auditoria).where(eq(auditoria.accion, "formulario.denuncia")),
    ).toHaveLength(0);
  });
});
