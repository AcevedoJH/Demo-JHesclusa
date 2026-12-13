import { describe, expect, it } from "vitest";
import { destinoDeServidor } from "../../servidor/gateway/traductor";

// El MCP multiuso habla Streamable HTTP en `/mcp`: el destino debe llevar `fetch` (si no, el pool usaría el SSE antiguo).
const srv = { boveda: { descifrar: () => "tok" }, bd: {}, fetchExterno: undefined } as never;
const base = { id: "s1", urlMcp: "http://m:3000/mcp", tokenMcpCifrado: "x", host: null };

describe("destinoDeServidor", () => {
  it("multiuso: usa Streamable HTTP (lleva fetch)", () => {
    const d = destinoDeServidor(srv, {
      ...base,
      tipo: "multipurpose",
      origen: "platform",
    } as never);
    expect(typeof d.fetch).toBe("function");
  });
  it("servidor de plataforma normal: SSE (sin fetch)", () => {
    const d = destinoDeServidor(srv, {
      ...base,
      tipo: "approval-queue",
      origen: "platform",
    } as never);
    expect(d.fetch).toBeUndefined();
  });
});
