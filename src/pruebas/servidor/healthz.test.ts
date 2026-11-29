// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/healthz/route";

describe("GET /api/healthz", () => {
  it("responde que el proceso vive, sin datos y sin guardarse en cachés", async () => {
    const r = await GET(new Request("http://localhost/api/healthz"));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
});
