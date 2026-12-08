// @vitest-environment node
// Cliente del panel hacia la puerta de administración del MCP multiuso (doc 37). Se prueba contra un MCP FALSO que
// comprueba el token derivado como el real: si el cliente enviara otro token, o el maestro, nada funcionaría.
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorHttp } from "@/servidor/http/errores";
import { ClienteMultiuso } from "@/servidor/mcp/clienteMultiuso";
import { AMBITO_SERVICIO, derivarTokenAdmin } from "@/servidor/mcp/tokenDerivado";
import { MAESTRO_PRUEBA, McpMultiusoFalso, PERFIL_A, PERFIL_B } from "./mcpMultiusoFalso";

describe("token derivado", () => {
  it("vector de prueba común con el MCP (doc 37)", () => {
    expect(derivarTokenAdmin("a".repeat(32), "service")).toBe(
      "f13c8d13db07f04b23f35848ca9407bc013a263ec5d74a36a72ffaf2cb92d8bc",
    );
  });
  it("es HMAC-SHA256 con el prefijo con versión; distinto por ámbito y por maestro; no contiene el maestro", () => {
    const m = "m".repeat(40);
    expect(derivarTokenAdmin(m, "prf_x")).toBe(
      createHmac("sha256", m).update("mcp-admin-v1:prf_x").digest("hex"),
    );
    expect(derivarTokenAdmin(m, "prf_x")).not.toBe(derivarTokenAdmin(m, "prf_y"));
    expect(derivarTokenAdmin(m, "prf_x")).not.toBe(derivarTokenAdmin("n".repeat(40), "prf_x"));
    expect(derivarTokenAdmin(m, "prf_x")).not.toContain(m);
  });
});

describe("ClienteMultiuso", () => {
  let mcp: McpMultiusoFalso;
  let cliente: ClienteMultiuso;
  let registros: string[];

  beforeEach(async () => {
    mcp = new McpMultiusoFalso();
    await mcp.iniciar();
    cliente = new ClienteMultiuso({ urlBase: mcp.url, secretoMaestro: MAESTRO_PRUEBA });
    registros = [];
    vi.spyOn(console, "error").mockImplementation(
      (...a: unknown[]) => void registros.push(a.join(" ")),
    );
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await mcp.cerrar();
  });

  const fallo = async (p: Promise<unknown>): Promise<ErrorHttp> => {
    try {
      await p;
    } catch (e) {
      return e as ErrorHttp;
    }
    throw new Error("debía fallar");
  };

  it("estado: con el token de ámbito `service`, y se valida la respuesta", async () => {
    const e = await cliente.estado();
    expect(e.admin_token).toMatchObject({ age_days: 7, max_age_days: 30, overdue: false });
    expect(e.in_flight.total).toBe(0);
    expect(mcp.peticiones[0]?.autorizacion).toBe(
      `Bearer ${derivarTokenAdmin(MAESTRO_PRUEBA, AMBITO_SERVICIO)}`,
    );
  });

  it("el secreto maestro NO viaja nunca, en ninguna petición", async () => {
    await cliente.estado();
    await cliente.crearPerfil();
    await cliente.catalogo(PERFIL_A, "es");
    await cliente.guardarModulo(PERFIL_A, "notify", { telegram_token: "x" });
    await cliente.borrarPerfil(PERFIL_A);
    expect(mcp.peticiones.length).toBe(5);
    for (const p of mcp.peticiones) expect(p.autorizacion).not.toContain(MAESTRO_PRUEBA);
  });

  it("alta: devuelve el id y el token del agente (solo existe en esa respuesta)", async () => {
    expect(await cliente.crearPerfil()).toEqual({
      profileId: PERFIL_A,
      tokenAgente: "mpm_token_de_agente_de_prueba",
    });
    expect(mcp.peticiones[0]?.metodo).toBe("POST");
  });

  it("cada servidor usa SU token: ámbito = su id, y `X-Profile-Id` en las rutas de servidor", async () => {
    await cliente.catalogo(PERFIL_B, "es");
    const p = mcp.peticiones[0];
    expect(p?.perfil).toBe(PERFIL_B);
    expect(p?.autorizacion).toBe(`Bearer ${derivarTokenAdmin(MAESTRO_PRUEBA, PERFIL_B)}`);
    expect(p?.autorizacion).not.toBe(`Bearer ${derivarTokenAdmin(MAESTRO_PRUEBA, PERFIL_A)}`);
  });

  it("baja y rotación del token de agente: ámbito = el id de la ruta", async () => {
    await cliente.rotarTokenAgente(PERFIL_A);
    await cliente.borrarPerfil(PERFIL_A);
    for (const p of mcp.peticiones) {
      expect(p.autorizacion).toBe(`Bearer ${derivarTokenAdmin(MAESTRO_PRUEBA, PERFIL_A)}`);
      expect(p.perfil).toBeUndefined();
    }
  });

  it("reenvía Accept-Language: el catálogo llega en el idioma de la persona", async () => {
    const es = await cliente.catalogo(PERFIL_A, "es");
    const en = await cliente.catalogo(PERFIL_A, "en");
    expect(es[0]?.name).toBe("Avisos al móvil");
    expect(en[0]?.name).toBe("Mobile notifications");
    expect(mcp.peticiones.map((p) => p.idioma)).toEqual(["es", "en"]);
  });

  it("los secretos solo se ven como «guardado»; nunca su valor", async () => {
    await cliente.guardarModulo(PERFIL_A, "notify", { telegram_token: "TOKEN-SECRETO-123" });
    const activos = await cliente.modulosActivos(PERFIL_A);
    expect(activos).toEqual([
      { id: "notify", config: {}, secrets: { telegram_token: { stored: true } } },
    ]);
    expect(JSON.stringify(activos)).not.toContain("TOKEN-SECRETO-123");
  });

  it("si el MCP devolviera un secreto en claro, el cliente lo rechaza (502) y no lo pasa", async () => {
    mcp.forzar = {
      status: 200,
      cuerpo: { modules: [{ id: "notify", config: {}, secrets: { telegram_token: "EN-CLARO" } }] },
    };
    const e = await fallo(cliente.modulosActivos(PERFIL_A));
    expect(e.status).toBe(502);
    expect(e.code).toBe("upstream_error");
    expect(JSON.stringify(e)).not.toContain("EN-CLARO");
  });

  it("422 de configuración: dice QUÉ campo y por qué, nunca el valor", async () => {
    const e = await fallo(
      cliente.guardarModulo(PERFIL_A, "notify", { telegram_token: "invalido" }),
    );
    expect(e.status).toBe(422);
    expect(e.code).toBe("validation_failed");
    expect(e.extras.errors).toEqual([{ field: "telegram_token", code: "invalid_format" }]);
  });

  it("429: es «espera N s», NUNCA un token inválido", async () => {
    mcp.forzar = {
      status: 429,
      cuerpo: { error: { code: "rate_limited", params: { retry_after: 30 }, message: "x" } },
      cabeceras: { "retry-after": "30" },
    };
    const e = await fallo(cliente.estado());
    expect(e.status).toBe(429);
    expect(e.code).toBe("rate_limited");
    expect(e.extras.retryAfter).toBe(30);
  });

  it("403 (token mal puesto) → 502 genérico y sin detalles; el log no lleva el token ni el maestro", async () => {
    const malo = new ClienteMultiuso({ urlBase: mcp.url, secretoMaestro: "otro".repeat(12) });
    const e = await fallo(malo.estado());
    expect(e.status).toBe(502);
    expect(e.code).toBe("upstream_error");
    const log = registros.join("\n");
    expect(log).toContain("mcp_multiuso_respuesta_inesperada");
    expect(log).not.toContain("otro".repeat(12));
    expect(log).not.toContain(derivarTokenAdmin("otro".repeat(12), AMBITO_SERVICIO));
  });

  it("sin conexión → 502 genérico; no se registra la URL", async () => {
    const url = mcp.url;
    await mcp.cerrar();
    const e = await fallo(
      new ClienteMultiuso({ urlBase: url, secretoMaestro: MAESTRO_PRUEBA }).estado(),
    );
    expect(e.status).toBe(502);
    expect(registros.join("\n")).not.toContain(url);
    // para que `afterEach` pueda cerrar sin error
    mcp = new McpMultiusoFalso();
    await mcp.iniciar();
  });

  it("respuesta con otra forma → 502 (no se reenvía JSON sin mirar)", async () => {
    mcp.forzar = { status: 200, cuerpo: { cualquier: "cosa" } };
    expect((await fallo(cliente.estado())).status).toBe(502);
  });

  it("un id de servidor con forma inválida da 404 y NO sale ninguna petición", async () => {
    for (const malo of ["esto-no-es-un-id", "", `prf_${"A".repeat(21)}`, "../profiles"]) {
      expect((await fallo(cliente.catalogo(malo, "es"))).status).toBe(404);
      expect((await fallo(cliente.borrarPerfil(malo))).status).toBe(404);
    }
    expect((await fallo(cliente.guardarModulo(PERFIL_A, "../x", {}))).status).toBe(404);
    expect(mcp.peticiones).toHaveLength(0);
  });
});
