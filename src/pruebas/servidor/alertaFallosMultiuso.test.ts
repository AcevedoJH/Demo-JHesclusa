// @vitest-environment node
// "A publication failed" email with the MULTIPURPOSE server: Instagram, webhook and email, with their reason.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { servidoresMcp } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import type { EnviadorCorreo, MensajeCorreo } from "@/servidor/correo/enviador";
import type { Servidor } from "@/servidor/http/contexto";
import { avisarFallosDePublicacion } from "@/servidor/mcp/alertaFallos";
import { registrarServicioMcp, SLUG_MULTIUSO } from "@/servidor/mcp/servicioMcp";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
} from "./ayudasHttp";
import { MAESTRO_PRUEBA, McpMultiusoFalso } from "./mcpMultiusoFalso";

class CorreoFalso implements EnviadorCorreo {
  enviados: MensajeCorreo[] = [];
  enviar(m: MensajeCorreo): Promise<{ entregado: boolean }> {
    this.enviados.push(m);
    return Promise.resolve({ entregado: true });
  }
}

let srv: Servidor;
let bd: Bd;
let cerrarBd: () => Promise<void>;
let mcp: McpMultiusoFalso;
let correo: CorreoFalso;
let perfil: string;
const reciente = () => new Date(Date.now() - 3_600_000).toISOString();
const base = (id: string, module: string, extra: Record<string, unknown>) => ({
  id,
  module,
  status: "failed",
  version: 2,
  created_at: reciente(),
  updated_at: reciente(),
  approved_at: null,
  published_at: null,
  reason_code: "x",
  result: null,
  ...extra,
});

beforeEach(async () => {
  ({ srv, bd, cerrar: cerrarBd } = await crearServidorPrueba());
  correo = new CorreoFalso();
  srv.correo = correo;
  mcp = new McpMultiusoFalso();
  mcp.perfilesUnicos = true;
  await mcp.iniciar();
  await registrarServicioMcp(bd, srv.boveda, {
    slug: SLUG_MULTIUSO,
    urlAdmin: mcp.url,
    urlMcp: "http://multipurpose-mcp:3000",
    secretoMaestro: MAESTRO_PRUEBA,
  });
  const c = new ClientePrueba(srv);
  await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
  await activarDosFactoresDelTitular(bd);
  const sid = (
    await c.pedir("POST /catalog/:id/activate", { name: "Multi" }, { params: { id: "multiuso" } })
  ).cuerpo.id as string;
  const [fila] = await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, sid));
  perfil = fila!.perfilMcp!;
});
afterEach(async () => {
  await mcp.cerrar();
  await cerrarBd();
});

describe("aviso de fallos con el servidor multiuso", () => {
  it("un fallo de cada módulo → un solo correo con el tipo y el motivo, sin destinatarios ni contenido", async () => {
    mcp.trabajos.set(perfil, [
      {
        ...base("11111111-1111-4111-8111-111111111111", "instagram", {
          media_type: "IMAGE",
          media_url: "https://cdn.ejemplo.com/a.jpg",
          caption: "PIE-PRIVADO",
          alt_text: null,
          share_to_feed: null,
          publish_at: reciente(),
          media_check: null,
          reason: "Instagram rechazó la foto",
        }),
      },
      {
        ...base("22222222-2222-4222-8222-222222222222", "webhook", {
          event: "pedido",
          payload: { secreto: "PAYLOAD-PRIVADO" },
          reason: "El destino devolvió 500",
        }),
      },
      {
        ...base("33333333-3333-4333-8333-333333333333", "email", {
          to: ["alguien@ejemplo.com"],
          subject: "ASUNTO-PRIVADO",
          text: "TEXTO-PRIVADO",
          recipients_count: 1,
          content_erased: false,
          reason: "El proveedor rechazó el envío",
        }),
      },
      // One that has not failed: it does not count.
      {
        ...base("44444444-4444-4444-8444-444444444444", "webhook", {
          event: "x",
          payload: {},
          status: "published",
        }),
      },
    ]);
    const r = await avisarFallosDePublicacion(srv);
    expect(r).toMatchObject({ personasAvisadas: 1, fallosAvisados: 3 });
    expect(correo.enviados).toHaveLength(1);
    const m = correo.enviados[0]!;
    expect(m.para).toBe(CORREO_TITULAR);
    for (const t of [
      "Instagram rechazó la foto",
      "El destino devolvió 500",
      "El proveedor rechazó el envío",
      "Webhook",
      "Correo",
    ])
      expect(m.texto).toContain(t);
    for (const privado of [
      "PIE-PRIVADO",
      "PAYLOAD-PRIVADO",
      "ASUNTO-PRIVADO",
      "TEXTO-PRIVADO",
      "alguien@ejemplo.com",
    ])
      expect(JSON.stringify(m)).not.toContain(privado);
    // It is not repeated.
    await avisarFallosDePublicacion(srv);
    expect(correo.enviados).toHaveLength(1);
  });
});
