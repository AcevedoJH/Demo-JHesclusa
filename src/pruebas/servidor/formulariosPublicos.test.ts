// @vitest-environment node
// BE-17: formularios públicos (contacto y denuncias, DSA art. 16). Sin sesión; acuse con referencia; campo trampa;
// límite de envíos; token anti-bot; nunca se guarda la IP ni el texto va a la auditoría.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auditoria, denuncias, mensajesContacto } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import { LimiteEnvios, type VerificadorCaptcha } from "@/servidor/formularios/antiSpam";
import { purgarFormulariosAntiguos } from "@/servidor/formularios/retencion";
import type { Servidor } from "@/servidor/http/contexto";
import { ClientePrueba, crearServidorPrueba } from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let c: ClientePrueba;
const correos: MensajeCorreo[] = [];

const contacto = (extra: Record<string, unknown> = {}) => ({
  type: "doubt",
  subject: "Una duda",
  message: "¿Cómo conecto mi servidor?",
  email: "persona@ejemplo.com",
  website: "",
  ...extra,
});
const denuncia = (extra: Record<string, unknown> = {}) => ({
  content: "Una publicación con datos de terceros",
  location: "https://ejemplo.com/p/1",
  reason: "Publica datos personales sin consentimiento",
  name: "Marta",
  email: "marta@ejemplo.com",
  good_faith: true,
  child_abuse: false,
  website: "",
  ...extra,
});

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  correos.length = 0;
  const enviador: EnviadorCorreo = {
    enviar: async (m) => {
      correos.push(m);
      return { entregado: true };
    },
  };
  srv.correo = enviador;
  c = new ClientePrueba(srv);
});
afterEach(() => cerrarBd());

describe("contacto", () => {
  it("sin sesión: guarda el mensaje, devuelve el acuse y avisa por correo", async () => {
    const r = await c.pedir("POST /contact", contacto());
    expect(r.status).toBe(201);
    expect(r.cuerpo.reference).toMatch(/^SOP-[A-Z2-9]{6}$/);
    const [f] = await bd.select().from(mensajesContacto);
    expect(f).toMatchObject({
      asunto: "Una duda",
      correo: "persona@ejemplo.com",
      estado: "received",
    });
    expect(correos.some((m) => m.para === "persona@ejemplo.com")).toBe(true);
    // La auditoría lleva la referencia, nunca el texto ni el correo.
    const a = (await bd.select().from(auditoria)).find((x) => x.accion === "formulario.contacto");
    expect(a?.referencia).toBe(r.cuerpo.reference);
    expect(JSON.stringify(a)).not.toContain("persona@ejemplo.com");
  });

  it("datos no válidos: 422 y no se guarda nada", async () => {
    for (const mal of [
      { email: "no-es-un-correo" },
      { subject: "" },
      { type: "otro" },
      { message: "x".repeat(2001) },
    ])
      expect((await c.pedir("POST /contact", contacto(mal))).status).toBe(422);
    expect(await bd.select().from(mensajesContacto)).toHaveLength(0);
  });

  it("campo trampa lleno: acuse normal pero no se guarda ni se envía nada", async () => {
    const r = await c.pedir("POST /contact", contacto({ website: "http://spam.example" }));
    expect(r.status).toBe(201);
    expect(r.cuerpo.reference).toMatch(/^SOP-/);
    expect(await bd.select().from(mensajesContacto)).toHaveLength(0);
    expect(correos).toHaveLength(0);
  });

  it("un fallo del proveedor de correo no pierde el mensaje", async () => {
    srv.correo = {
      enviar: async () => {
        throw new Error("proveedor caído");
      },
    };
    expect((await c.pedir("POST /contact", contacto())).status).toBe(201);
    expect(await bd.select().from(mensajesContacto)).toHaveLength(1);
  });
});

describe("denuncias (DSA art. 16)", () => {
  it("guarda la denuncia con su referencia y envía el acuse a quien avisa", async () => {
    const r = await c.pedir("POST /abuse-reports", denuncia());
    expect(r.status).toBe(201);
    expect(r.cuerpo.reference).toMatch(/^DEN-[A-Z2-9]{6}$/);
    const [f] = await bd.select().from(denuncias);
    expect(f).toMatchObject({
      nombre: "Marta",
      correo: "marta@ejemplo.com",
      estado: "received",
      abusoInfantil: false,
    });
    expect(correos.find((m) => m.para === "marta@ejemplo.com")?.texto).toContain(
      r.cuerpo.reference,
    );
  });

  it("exige la declaración de buena fe y, salvo abuso infantil, nombre y correo", async () => {
    expect((await c.pedir("POST /abuse-reports", denuncia({ good_faith: false }))).status).toBe(
      422,
    );
    expect((await c.pedir("POST /abuse-reports", denuncia({ name: "" }))).status).toBe(422);
    expect((await c.pedir("POST /abuse-reports", denuncia({ email: "" }))).status).toBe(422);
    expect((await c.pedir("POST /abuse-reports", denuncia({ email: "roto" }))).status).toBe(422);
    expect(await bd.select().from(denuncias)).toHaveLength(0);
  });

  it("abuso sexual infantil: nombre y correo opcionales (art. 16.2.c), sin acuse por correo si no hay", async () => {
    const r = await c.pedir(
      "POST /abuse-reports",
      denuncia({ child_abuse: true, name: "", email: "" }),
    );
    expect(r.status).toBe(201);
    const [f] = await bd.select().from(denuncias);
    expect(f).toMatchObject({ abusoInfantil: true, nombre: null, correo: null });
    expect(correos.every((m) => !m.asunto.includes("Hemos recibido tu aviso"))).toBe(true);
  });

  it("campo trampa: acuse normal y nada guardado", async () => {
    const r = await c.pedir("POST /abuse-reports", denuncia({ website: "x" }));
    expect(r.status).toBe(201);
    expect(await bd.select().from(denuncias)).toHaveLength(0);
  });

  it("no guarda la IP en ninguna parte", async () => {
    await c.pedir("POST /abuse-reports", denuncia(), { ip: "203.0.113.77" });
    const todo = JSON.stringify([
      await bd.select().from(denuncias),
      await bd.select().from(auditoria),
    ]);
    expect(todo).not.toContain("203.0.113.77");
  });
});

describe("anti-spam", () => {
  it("el límite de envíos por IP responde 429 limit_reached y cuenta cada formulario", async () => {
    srv.limiteFormularios = new LimiteEnvios(3);
    for (let i = 0; i < 2; i++)
      expect((await c.pedir("POST /contact", contacto(), { ip: "198.51.100.1" })).status).toBe(201);
    expect((await c.pedir("POST /abuse-reports", denuncia(), { ip: "198.51.100.1" })).status).toBe(
      201,
    );
    const r = await c.pedir("POST /contact", contacto(), { ip: "198.51.100.1" });
    expect([r.status, r.cuerpo.code]).toEqual([429, "limit_reached"]);
    // Otra IP no se ve afectada.
    expect((await c.pedir("POST /contact", contacto(), { ip: "198.51.100.2" })).status).toBe(201);
  });

  it("un token anti-bot rechazado da 403 captcha_failed y no guarda nada", async () => {
    const cerrado: VerificadorCaptcha = { verificar: async () => false };
    srv.captcha = cerrado;
    const r = await c.pedir("POST /contact", contacto({ captcha_token: "malo" }));
    expect([r.status, r.cuerpo.code]).toEqual([403, "captcha_failed"]);
    expect((await c.pedir("POST /abuse-reports", denuncia())).status).toBe(403);
    expect(await bd.select().from(mensajesContacto)).toHaveLength(0);
  });

  it("`GET /public-config` es público y entrega solo la clave de SITIO de reCAPTCHA (o null)", async () => {
    let r = await c.pedir("GET /public-config");
    expect([r.status, r.cuerpo]).toEqual([200, { recaptcha_site_key: null }]);
    srv.config = { ...srv.config, RECAPTCHA_SITE_KEY: "CLAVE-DE-SITIO-DE-PRUEBA-123" };
    r = await c.pedir("GET /public-config");
    expect(r.cuerpo).toEqual({ recaptcha_site_key: "CLAVE-DE-SITIO-DE-PRUEBA-123" });
    expect(JSON.stringify(r.cuerpo)).not.toMatch(/secret/i);
  });

  it("el límite de la ventana se libera con el tiempo", () => {
    let t = 0;
    const l = new LimiteEnvios(1, 1000, () => t);
    l.anotar("ip");
    expect(l.espera("ip")).toBe(1);
    t = 1001;
    expect(l.espera("ip")).toBeNull();
  });
});

describe("retención a los 12 meses", () => {
  it("borra contacto y denuncias cerradas; no las abiertas ni las de abuso infantil", async () => {
    const antiguo = new Date();
    antiguo.setUTCMonth(antiguo.getUTCMonth() - 13);
    const base = {
      contenido: "c",
      ubicacion: "u",
      motivo: "m",
      buenaFe: true,
      recibidaEn: antiguo,
    };
    await bd.insert(mensajesContacto).values({
      referencia: "SOP-AAAAAA",
      tipo: "doubt",
      asunto: "a",
      mensaje: "m",
      correo: "a@b.es",
      recibidaEn: antiguo,
    });
    await bd.insert(denuncias).values([
      {
        ...base,
        referencia: "DEN-CERRAD",
        nombre: "n",
        correo: "n@b.es",
        estado: "resolved",
        decision: "Atendido y retirado.",
      },
      { ...base, referencia: "DEN-ABIERT", nombre: "n", correo: "n@b.es", estado: "received" },
      {
        ...base,
        referencia: "DEN-INFANT",
        abusoInfantil: true,
        estado: "resolved",
        decision: "Comunicado a la autoridad.",
      },
    ]);
    const r = await purgarFormulariosAntiguos(srv);
    expect(r).toEqual({ contacto: 1, denuncias: 1 });
    const quedan = (await bd.select().from(denuncias)).map((x) => x.referencia).sort();
    expect(quedan).toEqual(["DEN-ABIERT", "DEN-INFANT"]);
  });
});
