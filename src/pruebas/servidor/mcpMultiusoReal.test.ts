// @vitest-environment node
// The panel against the REAL multipurpose MCP (the `dist/index.js` process of the sibling project), not the
// fake one. It checks what the fake only imitates: that the panel's Zod schemas accept what the real MCP
// returns, and that the complete path works (create server, activate a module, propose as an agent, see the
// proposal in the inbox, reject it and the MCP deleting the email's content).
// It SKIPS itself if the MCP is not compiled (`npm run build` in ../Multipurpose-MCP): it does not exist in the panel's CI.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { servidoresMcp } from "@/servidor/bd/esquema";
import { contextoTokenMcp } from "@/servidor/http/manejadoresCola";
import { registrarServicioMcp, SLUG_MULTIUSO } from "@/servidor/mcp/servicioMcp";
import {
  activarDosFactoresDelTitular,
  ClientePrueba,
  CLAVE_PRUEBA,
  CORREO_TITULAR,
  crearServidorPrueba,
} from "./ayudasHttp";

const DIST = resolve(process.cwd(), "../Multipurpose-MCP/dist/index.js");
const hayMcp = existsSync(DIST);
const ADMIN_TOKEN = "t".repeat(40);

/** A free port (opened and closed right away). */
const puertoLibre = () =>
  new Promise<number>((ok) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => ok(port));
    });
  });

async function esperar(url: string) {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(url)).status < 500) return;
    } catch {
      /* not listening yet */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("el MCP real no arrancó");
}

describe.skipIf(!hayMcp)("el panel contra el MCP multiuso real", () => {
  let proceso: ChildProcess;
  let datos: string;
  let puertoMcp: number;
  let puertoAdmin: number;

  beforeAll(async () => {
    datos = mkdtempSync(join(tmpdir(), "mcp-real-"));
    puertoMcp = await puertoLibre();
    puertoAdmin = await puertoLibre();
    proceso = spawn(process.execPath, [DIST], {
      env: {
        PATH: process.env["PATH"] ?? "",
        PORT: String(puertoMcp),
        ADMIN_PORT: String(puertoAdmin),
        ADMIN_TOKEN,
        MASTER_KEYS: `1:${Buffer.alloc(32, 7).toString("base64")}`,
        MASTER_KEY_ACTIVE: "1",
        DATA_DIR: datos,
        LOG_LEVEL: "error",
      } as unknown as NodeJS.ProcessEnv,
      stdio: "ignore",
    });
    await esperar(`http://127.0.0.1:${puertoMcp}/healthz`);
  }, 30_000);

  afterAll(() => {
    proceso?.kill("SIGTERM");
    if (datos) rmSync(datos, { recursive: true, force: true });
  });

  it("crea un servidor, activa el correo, ve la propuesta del agente y la rechaza (el MCP borra el contenido)", async () => {
    const { srv, bd, cerrar } = await crearServidorPrueba();
    try {
      await registrarServicioMcp(bd, srv.boveda, {
        slug: SLUG_MULTIUSO,
        urlAdmin: `http://127.0.0.1:${puertoAdmin}`,
        urlMcp: `http://127.0.0.1:${puertoMcp}`,
        secretoMaestro: ADMIN_TOKEN,
      });
      const c = new ClientePrueba(srv);
      await c.pedir("POST /auth/login", { email: CORREO_TITULAR, password: CLAVE_PRUEBA });
      await activarDosFactoresDelTitular(bd);

      // 1. Registration from the catalogue (creates the profile in the real MCP).
      const alta = await c.pedir(
        "POST /catalog/:id/activate",
        { name: "Correo real" },
        { params: { id: "multiuso" } },
      );
      expect(alta.status).toBe(201);
      const sid = alta.cuerpo.id as string;

      // 2. The real module catalogue arrives whole and with the secrets only as "stored".
      const lista = await c.pedir("GET /servers/:sid/modules", undefined, { params: { sid } });
      expect(lista.status).toBe(200);
      const ids = (lista.cuerpo.modules as { id: string }[]).map((m) => m.id).sort();
      expect(ids).toEqual(expect.arrayContaining(["email", "instagram", "webhook"]));

      // 2b. In Spanish and English (the language travels to the real MCP).
      const nombreEn = async (lang: string) => {
        const r = await c.pedir("GET /servers/:sid/modules", undefined, {
          params: { sid },
          consulta: { lang },
        });
        return (r.cuerpo.modules as { id: string; name: string }[]).find((m) => m.id === "email")!
          .name;
      };
      expect(await nombreEn("es")).toBe("Correo saliente");
      expect(await nombreEn("en")).toBe("Outgoing email");

      // 3. Activates email with a fake key (nothing is ever sent without approval).
      const guardado = await c.pedir(
        "PUT /servers/:sid/modules/:mid",
        {
          fields: {
            provider: "brevo",
            api_key: "clave-falsa-123456",
            from_email: "yo@ejemplo.com",
          },
        },
        { params: { sid, mid: "email" } },
      );
      expect(guardado.status).toBe(200);
      expect(JSON.stringify(guardado.cuerpo)).not.toContain("clave-falsa-123456");

      // 4. The AGENT proposes an email through the real MCP door, with the server's token.
      const [fila] = await bd.select().from(servidoresMcp).where(eq(servidoresMcp.id, sid));
      const token = srv.boveda.descifrar(fila!.tokenMcpCifrado!, contextoTokenMcp(sid));
      const r = await fetch(`http://127.0.0.1:${puertoMcp}/mcp`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "send_email",
            arguments: { to: ["ana@ejemplo.com"], subject: "Hola", text: "Texto de prueba" },
          },
        }),
      });
      expect(r.status).toBe(200);

      // 5. The panel's inbox sees it (schemas validated against the real MCP).
      const bandeja = await c.pedir("GET /servers/:sid/posts", undefined, { params: { sid } });
      expect(bandeja.status).toBe(200);
      const items = bandeja.cuerpo.items as Record<string, unknown>[];
      expect(items).toHaveLength(1);
      const correo = items[0]!;
      expect(correo).toMatchObject({
        module: "email",
        status: "pending_approval",
        to: ["ana@ejemplo.com"],
        subject: "Hola",
        content_erased: false,
        server_id: sid,
      });
      const resumen = await c.pedir("GET /servers/:sid/queue-summary", undefined, {
        params: { sid },
      });
      expect(resumen.cuerpo).toMatchObject({ pending_approval: 1, published: 0 });

      // 6. Reject: the MCP deletes the email's content.
      const rechazado = await c.pedir(
        "POST /servers/:sid/posts/:id/reject",
        { reason: "No lo esperaba" },
        { params: { sid, id: correo["id"] as string }, version: correo["version"] as number },
      );
      expect(rechazado.status).toBe(200);
      expect(rechazado.cuerpo).toMatchObject({ status: "rejected", content_erased: true });
      expect(JSON.stringify(rechazado.cuerpo)).not.toContain("Texto de prueba");
    } finally {
      await cerrar();
    }
  }, 60_000);
});
