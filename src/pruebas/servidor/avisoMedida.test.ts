// @vitest-environment node
// Measure-notice email: the person finds out even without entering the panel. Behind `EnviadorCorreo`:
// without a provider nothing happens (the measure holds anyway); it never carries the internal note nor does any text go to the audit log.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearAuth } from "@/servidor/auth/auth";
import { auditoria, session, user } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { componerAvisoMedida } from "@/servidor/correo/avisoMedida";
import type { MensajeCorreo } from "@/servidor/correo/enviador";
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

describe("texto del aviso (puro)", () => {
  const base = { avisosN: 0, urlPanel: "https://panel.ejemplo.com" };

  it("suspensión: bilingüe, con categoría, explicación, que decide una persona y cómo reclamar", () => {
    const m = componerAvisoMedida({
      ...base,
      tipo: "suspend",
      categoria: "third_data",
      explicacion: "Hemos comprobado datos de terceros.",
    });
    expect(m.asunto).toContain("suspendida");
    expect(m.asunto).toContain("suspended");
    expect(m.texto).toContain("Datos personales de terceros");
    expect(m.texto).toContain("Third-party personal data");
    expect(m.texto).toContain("Hemos comprobado datos de terceros.");
    expect(m.texto).toContain("Decisión tomada por una persona");
    expect(m.texto).toContain("Decision taken by a person");
    expect(m.texto).toContain("https://panel.ejemplo.com/login");
  });

  it("bloqueo usa el texto de bloqueo; reactivar distingue con y sin aviso", () => {
    expect(
      componerAvisoMedida({ ...base, tipo: "block", categoria: "fraud", explicacion: null }).texto,
    ).toContain("ha bloqueado tu cuenta");
    const limpio = componerAvisoMedida({
      ...base,
      tipo: "reactivate",
      categoria: null,
      explicacion: null,
    });
    expect(limpio.texto).toContain("sin aviso");
    const aviso = componerAvisoMedida({
      ...base,
      avisosN: 2,
      tipo: "reactivate",
      categoria: null,
      explicacion: null,
    });
    expect(aviso.texto).toContain("(2 de 3)");
    expect(aviso.texto).toContain("(2 of 3)");
  });

  it("una categoría desconocida no se cuela en el texto", () => {
    const m = componerAvisoMedida({
      ...base,
      tipo: "suspend",
      categoria: "<script>",
      explicacion: null,
    });
    expect(m.texto).not.toContain("<script>");
  });
});

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let titular: ClientePrueba;
let ana: string;
const enviados: MensajeCorreo[] = [];
const EXPL = "Hemos comprobado contenido con datos personales de terceras personas.";
const NOTA = "NOTA-INTERNA-SECRETA-no-debe-salir";

const aplicar = async (clave: string, cuerpo: Record<string, unknown>) => {
  await titular.pedir("POST /auth/reauth", { password: CLAVE_PRUEBA });
  return titular.pedir(clave as "POST /admin/users/:id/suspend", cuerpo, { params: { id: ana } });
};
const suspender = () =>
  aplicar("POST /admin/users/:id/suspend", {
    category: "third_data",
    explanation: EXPL,
    internal_note: NOTA,
  });

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  enviados.length = 0;
  srv.correo = {
    enviar: async (m) => {
      enviados.push(m);
      return { entregado: true };
    },
  };
  titular = new ClientePrueba(srv);
  await titular.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  const alta = await abierta.api.signUpEmail({
    body: { email: "ana@ejemplo.com", password: CLAVE_PRUEBA, name: "Ana" },
  });
  ana = alta.user.id;
  await bd.delete(session).where(eq(session.userId, ana));
});
afterEach(() => cerrarBd());

describe("envío al aplicar una medida", () => {
  it("suspender avisa a la persona, sin la nota interna, y lo anota sin texto ni correo", async () => {
    const r = await suspender();
    expect(r.status).toBe(200);
    expect(r.cuerpo.notified).toBe(true);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.para).toBe("ana@ejemplo.com");
    expect(enviados[0]!.texto).toContain(EXPL);
    expect(enviados[0]!.texto).not.toContain(NOTA);
    const a = (await bd.select().from(auditoria)).find((x) => x.accion === "cuenta.aviso_medida");
    expect(a?.detalles).toEqual({ tipo: "suspend", entregado: true });
    expect(JSON.stringify(a)).not.toContain("ana@ejemplo.com");
    expect(JSON.stringify(a)).not.toContain(EXPL);
  });

  it("reactivar y bloquear también avisan; borrar no", async () => {
    await suspender();
    await aplicar("POST /admin/users/:id/reactivate", { outcome: "warn", explanation: EXPL });
    expect(enviados.at(-1)!.asunto).toContain("activa");
    await suspender();
    await aplicar("POST /admin/users/:id/block", {
      category: "fraud",
      explanation: EXPL,
      confirm_email: "ana@ejemplo.com",
    });
    expect(enviados.at(-1)!.asunto).toContain("bloqueada");
    const antes = enviados.length;
    const r = await aplicar("POST /admin/users/:id/delete", {
      category: "fraud",
      confirm_email: "ana@ejemplo.com",
      evidence_considered: true,
      irreversible: true,
    });
    expect(r.status).toBe(200);
    expect(enviados).toHaveLength(antes);
  });

  it("sin proveedor (o con el proveedor caído) la medida vale y se dice notified:false", async () => {
    srv.correo = {
      enviar: async () => {
        throw new Error("caído");
      },
    };
    const r = await suspender();
    expect([r.status, r.cuerpo.notified]).toEqual([200, false]);
    expect((await bd.select().from(user).where(eq(user.id, ana)))[0]?.estado).toBe("suspended");
    const a = (await bd.select().from(auditoria)).find((x) => x.accion === "cuenta.aviso_medida");
    expect(a?.detalles).toEqual({ tipo: "suspend", entregado: false });
  });
});
