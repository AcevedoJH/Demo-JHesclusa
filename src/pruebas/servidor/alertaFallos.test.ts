// @vitest-environment node
// Correo cuando una publicación FALLA (Preferencias → Avisos): al instante, resumen diario o nada; sin repetir.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { guardarAjustes } from "@/servidor/ajustes/servicio";
import { crearAuth } from "@/servidor/auth/auth";
import { auditoria } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import { mensajeFalloPublicacion } from "@/servidor/correo/mensajeFalloPublicacion";
import type { Servidor } from "@/servidor/http/contexto";
import {
  avisarFallosDePublicacion,
  HORA_RESUMEN,
  HORAS_MAX_ANTIGUEDAD_FALLO,
} from "@/servidor/mcp/alertaFallos";
import { registrarServidorCola } from "@/servidor/mcp/registro";
import { SECRETO_PRUEBA } from "./ayudasAuth";
import { CLAVE_PRUEBA, crearServidorPrueba, ORIGEN } from "./ayudasHttp";
import { McpFalso, TOKEN_ADMIN_PRUEBA } from "./mcpFalso";

class CorreoFalso implements EnviadorCorreo {
  enviados: MensajeCorreo[] = [];
  entrega = true;
  enviar(m: MensajeCorreo): Promise<{ entregado: boolean }> {
    if (this.entrega) this.enviados.push(m);
    return Promise.resolve({ entregado: this.entrega });
  }
}

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let correo: CorreoFalso;
let mcp: McpFalso;
let ana: string;

const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();
const fallo = (cambios: Record<string, unknown> = {}) =>
  mcp.anadir({
    status: "failed",
    error: "El token de Instagram no es válido",
    updated_at: hace(1),
    ...cambios,
  });

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  correo = new CorreoFalso();
  srv.correo = correo;
  mcp = new McpFalso();
  await mcp.iniciar();
  const abierta = crearAuth({ bd, secreto: SECRETO_PRUEBA, urlBase: ORIGEN, permitirAltas: true });
  ana = (
    await abierta.api.signUpEmail({
      body: { email: "ana@ejemplo.com", password: CLAVE_PRUEBA, name: "Ana" },
    })
  ).user.id;
  await registrarServidorCola(bd, srv.boveda, {
    propietario: ana,
    nombre: "Mi Instagram",
    slug: "ig",
    urlAdmin: mcp.url,
    tokenAdmin: TOKEN_ADMIN_PRUEBA,
  });
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

/** Madrid en diciembre es UTC+1: a las 08:00 UTC ya son las 09:00 locales (después de HORA_RESUMEN). */
const MANANA = new Date(`2026-12-15T${String(HORA_RESUMEN).padStart(2, "0")}:00:00Z`);
const MADRUGADA = new Date("2026-12-15T03:00:00Z");

describe("aviso de publicación fallida (por defecto: al instante)", () => {
  it("un fallo reciente → un correo con servidor y motivo, sin contenido; no se repite", async () => {
    mcp.anadir({
      request: {
        media_type: "IMAGE",
        media_url: "https://x.org/a.jpg",
        caption: "SECRETO-DEL-PIE",
      },
    });
    const j = fallo();
    const r = await avisarFallosDePublicacion(srv);
    expect(r).toMatchObject({ personasAvisadas: 1, fallosAvisados: 1 });
    expect(correo.enviados).toHaveLength(1);
    const m = correo.enviados[0]!;
    expect(m.para).toBe("ana@ejemplo.com");
    expect(m.texto).toContain("Mi Instagram");
    expect(m.texto).toContain("El token de Instagram no es válido");
    expect(JSON.stringify(m)).not.toContain("SECRETO-DEL-PIE");
    expect(JSON.stringify(m)).not.toContain(j.id);
    // Segunda pasada: ya avisado.
    await avisarFallosDePublicacion(srv);
    expect(correo.enviados).toHaveLength(1);
    // Otro fallo nuevo → otro correo.
    fallo();
    await avisarFallosDePublicacion(srv);
    expect(correo.enviados).toHaveLength(2);
  });

  it("varios fallos en la misma pasada → UN solo correo", async () => {
    fallo();
    fallo();
    fallo();
    await avisarFallosDePublicacion(srv);
    expect(correo.enviados).toHaveLength(1);
    expect(correo.enviados[0]!.asunto).toContain("3");
  });

  it("los fallos antiguos (más de 48 h) y lo que no es «failed» no avisan", async () => {
    fallo({ updated_at: hace(HORAS_MAX_ANTIGUEDAD_FALLO + 1) });
    mcp.anadir({ status: "published" });
    mcp.anadir({ status: "pending_approval" });
    expect((await avisarFallosDePublicacion(srv)).fallosAvisados).toBe(0);
    expect(correo.enviados).toHaveLength(0);
  });

  it("si el correo no se entrega no se da por avisado y se reintenta", async () => {
    fallo();
    correo.entrega = false;
    expect((await avisarFallosDePublicacion(srv)).sinEntregar).toBe(1);
    expect(await bd.select().from(auditoria)).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ accion: "publicacion.aviso_fallo" })]),
    );
    correo.entrega = true;
    await avisarFallosDePublicacion(srv);
    expect(correo.enviados).toHaveLength(1);
  });

  it("si el MCP no responde, la pasada no falla ni avisa", async () => {
    fallo();
    mcp.forzarEstado = 500;
    await expect(avisarFallosDePublicacion(srv)).resolves.toMatchObject({ personasAvisadas: 0 });
    expect(correo.enviados).toHaveLength(0);
  });
});

describe("preferencia «correo cuando falla una publicación»", () => {
  it("«off»: no se envía nada", async () => {
    await guardarAjustes(bd, ana, {
      preferences: { notices: { publication_failed_email: "off" } },
    });
    fallo();
    await avisarFallosDePublicacion(srv);
    expect(correo.enviados).toHaveLength(0);
  });

  it("«daily»: nada de madrugada; un resumen por la mañana; y no otro antes de ~20 h", async () => {
    await guardarAjustes(bd, ana, {
      preferences: { notices: { publication_failed_email: "daily" } },
    });
    fallo();
    await avisarFallosDePublicacion(srv, MADRUGADA);
    expect(correo.enviados).toHaveLength(0);
    await avisarFallosDePublicacion(srv, MANANA);
    expect(correo.enviados).toHaveLength(1);
    expect(correo.enviados[0]!.asunto).toMatch(/Resumen/);
    // Nuevo fallo el mismo día: espera al resumen siguiente.
    fallo();
    await avisarFallosDePublicacion(srv, new Date(MANANA.getTime() + 3_600_000));
    expect(correo.enviados).toHaveLength(1);
  });

  it("«daily»: la hora del resumen es la de la ZONA de la persona, no la UTC", async () => {
    await guardarAjustes(bd, ana, {
      preferences: {
        notices: { publication_failed_email: "daily" },
        display: { time_zone: "America/Mexico_City" }, // UTC−6 en diciembre
      },
    });
    fallo();
    // 08:00 UTC = 02:00 en Ciudad de México: todavía de madrugada.
    await avisarFallosDePublicacion(srv, new Date("2026-12-15T08:00:00Z"));
    expect(correo.enviados).toHaveLength(0);
    // 14:00 UTC = 08:00 allí: ya toca.
    await avisarFallosDePublicacion(srv, new Date("2026-12-15T14:00:00Z"));
    expect(correo.enviados).toHaveLength(1);
  });

  it("no avisa a una cuenta suspendida o de baja", async () => {
    const { user } = await import("@/servidor/bd/esquema");
    const { eq } = await import("drizzle-orm");
    await bd
      .update(user)
      .set({ estado: "suspended", suspendidoEn: new Date() })
      .where(eq(user.id, ana));
    fallo();
    await avisarFallosDePublicacion(srv);
    expect(correo.enviados).toHaveLength(0);
  });
});

describe("mensajeFalloPublicacion", () => {
  const base = {
    para: "a@b.c",
    idioma: "es" as const,
    origen: "https://panel.ejemplo.org",
    modo: "instant" as const,
  };
  it("ES y EN, plural, y recorta la lista a 10 con «y N más»", () => {
    const fallos = Array.from({ length: 13 }, (_, i) => ({
      servidor: `S${i}`,
      modulo: "email",
      motivo: null,
    }));
    const es = mensajeFalloPublicacion({ ...base, fallos });
    expect(es.asunto).toBe("13 publicaciones han fallado");
    expect(es.texto).toContain("… y 3 más.");
    expect(es.texto).toContain("Correo");
    const en = mensajeFalloPublicacion({
      ...base,
      idioma: "en",
      modo: "daily",
      fallos: fallos.slice(0, 1),
    });
    expect(en.asunto).toBe("Summary: 1 failed post(s)");
    expect(en.html).toContain("https://panel.ejemplo.org/inbox");
  });
  it("el motivo se limpia: una línea y como mucho 200 caracteres", () => {
    const m = mensajeFalloPublicacion({
      ...base,
      fallos: [{ servidor: "S", modulo: "instagram", motivo: `a\n\n  b${"x".repeat(300)}` }],
    });
    expect(m.texto).not.toMatch(/a\n/);
    expect(m.texto.split("\n").find((l) => l.startsWith("•"))!.length).toBeLessThan(260);
  });
});
