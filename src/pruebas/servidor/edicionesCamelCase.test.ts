// @vitest-environment node
import { describe, expect, it } from "vitest";
import { EsquemaJobMcp } from "@/servidor/mcp/clienteCola";

// Fallo real (15/12/2026): el MCP envía las ediciones con `publishAt`/`altText` (camelCase) y el panel exigía
// snake_case, así que una edición de fecha hacía inválida TODA la lista de la bandeja.
const base = {
  id: "6915e4d6-c9ef-4439-85e7-9723d282a6f6",
  status: "rejected",
  version: 16,
  created_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-15T14:01:10.000Z",
  publish_at: "2026-12-15T14:00:00.000Z",
  created_by: "claude",
  request: { media_type: "IMAGE", media_url: "https://x.es/a.jpg" },
};

describe("EsquemaJobMcp: ediciones", () => {
  it("acepta `publishAt` y `altText` y los normaliza a snake_case", () => {
    const job = EsquemaJobMcp.parse({
      ...base,
      edits: [
        { at: "2026-12-15T13:57:50Z", by: "a", field: "publishAt", from: "x", to: "y" },
        { at: "2026-12-15T13:57:51Z", by: "a", field: "altText", from: null, to: "z" },
        { at: "2026-12-15T13:57:52Z", by: "a", field: "caption", from: null, to: "t" },
      ],
    });
    expect(job.edits.map((e) => e.field)).toEqual(["publish_at", "alt_text", "caption"]);
  });

  it("acepta también la forma snake_case del contrato", () => {
    const job = EsquemaJobMcp.parse({
      ...base,
      edits: [{ at: "a", by: "a", field: "publish_at", from: "x", to: "y" }],
    });
    expect(job.edits[0]?.field).toBe("publish_at");
  });

  it("sigue rechazando un campo desconocido", () => {
    expect(() =>
      EsquemaJobMcp.parse({
        ...base,
        edits: [{ at: "a", by: "a", field: "otra", from: null, to: null }],
      }),
    ).toThrow();
  });
});
