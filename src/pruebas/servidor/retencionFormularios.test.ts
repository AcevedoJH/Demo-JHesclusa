// @vitest-environment node
// Retención de los formularios públicos (doc 10 §17.7): contacto 12 meses desde la recepción; denuncias resueltas o
// rechazadas 12 meses desde la DECISIÓN; abiertas y de abuso infantil no se borran solas; aviso a los 90 días.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { avisarDenunciasSinResolver } from "@/servidor/formularios/avisoDenunciasSinResolver";
import { purgarFormulariosAntiguos } from "@/servidor/formularios/retencion";
import { auditoria, denuncias, mensajesContacto } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { CORREO_TITULAR, crearServidorPrueba } from "./ayudasHttp";

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
const buzon: MensajeCorreo[] = [];
class EnviadorCaptura implements EnviadorCorreo {
  async enviar(m: MensajeCorreo) {
    buzon.push(m);
    return { entregado: true };
  }
}

const hace = (meses: number, dias = 0) => {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - meses);
  d.setUTCDate(d.getUTCDate() - dias);
  return d;
};
let n = 0;
async function contacto(recibidaEn: Date) {
  n += 1;
  await bd.insert(mensajesContacto).values({
    referencia: `SOP-T${n}`,
    tipo: "doubt",
    asunto: "a",
    mensaje: "m",
    correo: "x@ejemplo.com",
    recibidaEn,
  });
}
async function denuncia(
  v: Partial<typeof denuncias.$inferInsert> & { recibidaEn: Date },
): Promise<string> {
  n += 1;
  const [d] = await bd
    .insert(denuncias)
    .values({
      referencia: `DEN-T${n}`,
      contenido: "c",
      ubicacion: "u",
      motivo: "m",
      nombre: "N",
      correo: "n@ejemplo.com",
      buenaFe: true,
      ...v,
    })
    .returning({ ref: denuncias.referencia });
  return d!.ref;
}
const referencias = async () =>
  (await bd.select({ r: denuncias.referencia }).from(denuncias)).map((x) => x.r);

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  buzon.length = 0;
  srv.correo = new EnviadorCaptura();
});
afterEach(() => cerrarBd());

describe("purga de formularios", () => {
  it("contacto: se borra a los 12 meses desde que se recibe, no antes", async () => {
    await contacto(hace(13));
    await contacto(hace(11));
    const r = await purgarFormulariosAntiguos(srv);
    expect(r.contacto).toBe(1);
    expect(await bd.select().from(mensajesContacto)).toHaveLength(1);
  });

  it("denuncia resuelta: cuenta desde la DECISIÓN, no desde la recepción", async () => {
    // Recibida hace 13 meses pero decidida hace 2: se conserva (la decisión motivada es reciente).
    const reciente = await denuncia({
      recibidaEn: hace(13),
      estado: "resolved",
      decision: "Retirado el contenido.",
      decididaEn: hace(2),
    });
    // Decidida hace 13 meses: se borra.
    const antigua = await denuncia({
      recibidaEn: hace(14),
      estado: "rejected",
      decision: "No incumple las normas.",
      decididaEn: hace(13),
    });
    const r = await purgarFormulariosAntiguos(srv);
    expect(r.denuncias).toBe(1);
    const quedan = await referencias();
    expect(quedan).toContain(reciente);
    expect(quedan).not.toContain(antigua);
  });

  it("no borra solas las abiertas ni las de abuso sexual infantil", async () => {
    const abierta = await denuncia({ recibidaEn: hace(20), estado: "under_review" });
    const infantil = await denuncia({
      recibidaEn: hace(20),
      estado: "resolved",
      decision: "Comunicado a la autoridad.",
      decididaEn: hace(18),
      abusoInfantil: true,
      nombre: null,
      correo: null,
    });
    expect((await purgarFormulariosAntiguos(srv)).denuncias).toBe(0);
    expect(await referencias()).toEqual(expect.arrayContaining([abierta, infantil]));
  });
});

describe("aviso de denuncia abierta (90 días)", () => {
  it("avisa al titular a los 90 días, una sola vez, sin datos de la denuncia", async () => {
    const vieja = await denuncia({ recibidaEn: new Date(Date.now() - 91 * 86_400_000) });
    await denuncia({ recibidaEn: new Date(Date.now() - 30 * 86_400_000) }); // todavía no
    await denuncia({
      recibidaEn: new Date(Date.now() - 200 * 86_400_000),
      estado: "resolved",
      decision: "Resuelta hace tiempo.",
      decididaEn: new Date(),
    }); // ya decidida: no
    expect(await avisarDenunciasSinResolver(srv)).toBe(1);
    expect(buzon).toHaveLength(1);
    expect(buzon[0]!.para).toBe(CORREO_TITULAR);
    expect(buzon[0]!.texto).toContain(vieja);
    expect(buzon[0]!.texto).not.toMatch(/ejemplo\.com|http/);
    expect(await avisarDenunciasSinResolver(srv)).toBe(0); // una sola vez
    const [a] = await bd
      .select()
      .from(auditoria)
      .where(eq(auditoria.accion, "denuncia.aviso_sin_resolver"));
    expect(a).toBeTruthy();
  });

  it("si el correo no sale, se reintenta en la siguiente pasada", async () => {
    await denuncia({ recibidaEn: new Date(Date.now() - 100 * 86_400_000) });
    srv.correo = { enviar: async () => ({ entregado: false }) };
    expect(await avisarDenunciasSinResolver(srv)).toBe(0);
    srv.correo = new EnviadorCaptura();
    expect(await avisarDenunciasSinResolver(srv)).toBe(1);
  });

  it("también avisa en una de abuso infantil abierta, y solo con la referencia", async () => {
    const ref = await denuncia({
      recibidaEn: new Date(Date.now() - 95 * 86_400_000),
      abusoInfantil: true,
      nombre: null,
      correo: null,
    });
    expect(await avisarDenunciasSinResolver(srv)).toBe(1);
    expect(buzon[0]!.texto).toContain(ref);
  });
});
