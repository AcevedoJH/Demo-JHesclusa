// @vitest-environment node
// El cliente del panel contra el MCP multiuso REAL (proceso de verdad, base SQLite temporal, puertos libres). Es la
// prueba de que el panel y el servicio hablan EL MISMO contrato y calculan EL MISMO token derivado.
// Se salta sola si el MCP no está construido (`npm run build` en `../Multipurpose-MCP`). Para exigirlo: MCP_REAL=1.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ErrorHttp } from "@/servidor/http/errores";
import { ClienteMultiuso } from "@/servidor/mcp/clienteMultiuso";

const RAIZ = path.resolve(import.meta.dirname, "../../../../Multipurpose-MCP");
const ARRANQUE = path.join(RAIZ, "dist/index.js");
const HAY_MCP = existsSync(ARRANQUE);
if (!HAY_MCP && process.env.MCP_REAL === "1")
  throw new Error("MCP_REAL=1 pero falta Multipurpose-MCP/dist");

const MAESTRO = "z".repeat(48);

async function puertoLibre(): Promise<number> {
  return new Promise((ok) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => ok(p));
    });
  });
}

describe.skipIf(!HAY_MCP)("ClienteMultiuso contra el MCP real", () => {
  let proceso: ChildProcess;
  let datos: string;
  let cliente: ClienteMultiuso;
  let urlAdmin: string;

  beforeAll(async () => {
    datos = mkdtempSync(path.join(tmpdir(), "panel-mcp-real-"));
    const [puerto, admin] = [await puertoLibre(), await puertoLibre()];
    urlAdmin = `http://127.0.0.1:${admin}`;
    proceso = spawn(process.execPath, [ARRANQUE], {
      cwd: RAIZ,
      env: {
        PATH: process.env.PATH ?? "",
        // Sin «production»: el MCP real prohíbe MASTER_KEYS en claro en producción (decisión D2, doc 41 §12).
        NODE_ENV: "development",
        ADMIN_TOKEN: MAESTRO,
        MASTER_KEYS: `1:${Buffer.alloc(32, 5).toString("base64")}`,
        MASTER_KEY_ACTIVE: "1",
        DATA_DIR: datos,
        PORT: String(puerto),
        ADMIN_PORT: String(admin),
        MODULES_ENABLED: "notify,api,email",
        ADMIN_TOKEN_ROTATED_AT: new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10),
        LOG_LEVEL: "error",
      },
      stdio: "ignore",
    });
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(`${urlAdmin}/healthz`)).ok) break;
      } catch {
        /* aún arrancando */
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    cliente = new ClienteMultiuso({ urlBase: urlAdmin, secretoMaestro: MAESTRO });
  }, 30_000);

  afterAll(async () => {
    proceso?.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 300));
    rmSync(datos, { recursive: true, force: true });
  });

  const fallo = async (p: Promise<unknown>): Promise<ErrorHttp> => {
    try {
      await p;
    } catch (e) {
      return e as ErrorHttp;
    }
    throw new Error("debía fallar");
  };

  it("estado: el token de servicio funciona y el MCP dice los días del token", async () => {
    const e = await cliente.estado();
    expect(e.admin_token.age_days).toBe(3);
    expect(e.admin_token.overdue).toBe(false);
    expect(e.in_flight.total).toBe(0);
  });

  it("recorrido completo de un servidor: alta, catálogo ES/EN, activar, secretos ocultos, rotar token, baja", async () => {
    const { profileId, tokenAgente } = await cliente.crearPerfil();
    expect(profileId).toMatch(/^prf_/);
    expect(tokenAgente).toMatch(/^mpm_/);

    const es = await cliente.catalogo(profileId, "es");
    const en = await cliente.catalogo(profileId, "en");
    expect(es.map((m) => m.id).sort()).toEqual(["api", "email", "notify"]);
    const avisosEs = es.find((m) => m.id === "notify");
    const avisosEn = en.find((m) => m.id === "notify");
    expect(avisosEs?.name).not.toBe(avisosEn?.name);
    expect(avisosEs?.fields.some((c) => c.secret)).toBe(true);

    // Configuración no válida: 422 por campo, sin valores.
    const malo = await fallo(
      cliente.guardarModulo(profileId, "api", { base_url: "http://no-es-https" }),
    );
    expect(malo.status).toBe(422);
    expect(malo.extras.errors?.length).toBeGreaterThan(0);

    // Activar de verdad y comprobar que el secreto solo se ve como «guardado».
    const guardado = await cliente.guardarModulo(profileId, "api", {
      base_url: "https://api.ejemplo.es/v1",
      token: "SECRETO-REAL-123",
    });
    expect(guardado.id).toBe("api");
    const activos = await cliente.modulosActivos(profileId);
    expect(activos).toHaveLength(1);
    expect(activos[0]?.secrets).toEqual({ token: { stored: true } });
    expect(JSON.stringify(activos)).not.toContain("SECRETO-REAL-123");

    const rotado = await cliente.rotarTokenAgente(profileId);
    expect(rotado.tokenAgente).not.toBe(tokenAgente);

    await cliente.quitarModulo(profileId, "api");
    expect(await cliente.modulosActivos(profileId)).toEqual([]);

    await cliente.borrarPerfil(profileId);
    expect((await fallo(cliente.catalogo(profileId, "es"))).status).toBe(404);
  });

  it("el catálogo real anuncia canales (grupo) y la ayuda «Detectar mi chat»; la ayuda valida sin salir a Internet", async () => {
    const { profileId } = await cliente.crearPerfil();
    const campos = (await cliente.catalogo(profileId, "es")).find((m) => m.id === "notify")!.fields;
    expect(campos.find((c) => c.name === "tg_token")?.group).toEqual({
      id: "telegram",
      label: "Telegram",
    });
    expect(campos.find((c) => c.name === "ntfy_topic")?.group?.id).toBe("ntfy");
    expect(campos.find((c) => c.name === "tg_chat")?.action).toEqual({
      id: "detect_telegram_chat",
      label: "Detectar mi chat",
    });
    // Sin token (ni escrito ni guardado) y con un token de formato malo: 422 con el campo, sin llamar a Telegram.
    const sin = await fallo(
      cliente.ejecutarAccion(profileId, "notify", "detect_telegram_chat", {}),
    );
    expect(sin.status).toBe(422);
    expect(sin.extras.errors).toEqual([{ field: "tg_token", code: "required" }]);
    const malo = await fallo(
      cliente.ejecutarAccion(profileId, "notify", "detect_telegram_chat", {
        tg_token: "no-es-un-token",
      }),
    );
    expect(malo.extras.errors).toEqual([{ field: "tg_token", code: "invalid_format" }]);
    // Una acción que no existe: 404.
    expect((await fallo(cliente.ejecutarAccion(profileId, "notify", "no_existe", {}))).status).toBe(
      404,
    );
    await cliente.borrarPerfil(profileId);
  });

  it("un servidor no puede tocar a otro: el token de uno no vale para el otro (el MCP real lo comprueba)", async () => {
    const a = await cliente.crearPerfil();
    const b = await cliente.crearPerfil();
    // Petición «a mano» con el token de A y la cabecera de B: el MCP real debe dar 403.
    const { derivarTokenAdmin } = await import("@/servidor/mcp/tokenDerivado");
    const r = await fetch(`${urlAdmin}/profile/modules`, {
      headers: {
        authorization: `Bearer ${derivarTokenAdmin(MAESTRO, a.profileId)}`,
        "x-profile-id": b.profileId,
      },
    });
    expect(r.status).toBe(403);
    await cliente.borrarPerfil(a.profileId);
    await cliente.borrarPerfil(b.profileId);
  });

  it("un maestro equivocado: 502 genérico (no se filtra nada)", async () => {
    const mal = new ClienteMultiuso({ urlBase: urlAdmin, secretoMaestro: "x".repeat(48) });
    expect((await fallo(mal.estado())).status).toBe(502);
  });
});
