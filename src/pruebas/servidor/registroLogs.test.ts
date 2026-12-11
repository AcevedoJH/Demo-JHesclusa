/**
 * Registro de logs (BE-18): lo sensible sale enmascarado y NADIE escribe en la consola por su cuenta.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { limpiar, redactar, registrarAviso, registrarError } from "@/servidor/registro";

afterEach(() => vi.restoreAllMocks());

describe("redactar", () => {
  it("quita credenciales de una cadena de conexión", () => {
    const t = redactar("connect ECONNREFUSED postgres://jhesclusa:S3cr3t-clave@db:5432/jhesclusa");
    expect(t).not.toContain("S3cr3t");
    expect(t).toContain("postgres://[oculto]@db");
  });
  it("oculta JWT, Bearer y Basic", () => {
    expect(redactar("jwt eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.firmaFirma123")).not.toContain("eyJ");
    expect(redactar("Authorization: Bearer abc123.def-456")).not.toContain("abc123");
    expect(redactar("basic dXNlcjpwYXNz")).not.toContain("dXNlcjpwYXNz");
  });
  it("oculta correos e IP (v4 y v6)", () => {
    const t = redactar("fallo para ana@ejemplo.org desde 203.0.113.45 y 2001:db8::1");
    expect(t).not.toMatch(/ana@|203\.0\.113|2001:db8/);
  });
  it("oculta cadenas largas con aspecto de secreto, pero respeta UUID y mensajes normales", () => {
    const hex = "b929654ee12f00f6c6ab0515a3693d21170b7445417be3b8bc6b37f5873b97fa";
    expect(redactar(`token ${hex}`)).not.toContain(hex);
    const uuid = "3f2b8c1e-9a4d-4e57-8f0a-1c2d3e4f5a6b";
    expect(redactar(uuid)).toBe(uuid);
    expect(redactar("mcp_multiuso_respuesta_inesperada")).toBe("mcp_multiuso_respuesta_inesperada");
    expect(redactar("arranque_fallido")).toBe("arranque_fallido");
  });
  it("acorta los textos largos", () => {
    expect(redactar("x ".repeat(500)).length).toBeLessThanOrEqual(301);
  });
});

describe("limpiar", () => {
  it("oculta el VALOR de las claves que suenan a secreto, sea lo que sea", () => {
    const r = limpiar({
      estado: 502,
      password: "hola",
      api_key: "no-importa",
      Authorization: "x",
      correo: "a@b.co",
      anidado: { token: "t", ok: "bien" },
    }) as Record<string, unknown>;
    expect(r["estado"]).toBe(502);
    expect(r["password"]).toBe("[oculto]");
    expect(r["api_key"]).toBe("[oculto]");
    expect(r["Authorization"]).toBe("[oculto]");
    expect(r["correo"]).toBe("[oculto]");
    expect(r["anidado"]).toEqual({ token: "[oculto]", ok: "bien" });
  });
  it("no se rompe con objetos profundos ni con tipos raros", () => {
    const a: Record<string, unknown> = {};
    let n = a;
    for (let i = 0; i < 10; i++) n = (n["h"] = {}) as Record<string, unknown>;
    expect(() => limpiar({ a, f: () => 1, s: Symbol("x") })).not.toThrow();
  });
});

describe("registrarError / registrarAviso", () => {
  it("escribe UNA línea JSON con nivel y con lo sensible enmascarado", () => {
    const salida = vi.spyOn(console, "error").mockImplementation(() => undefined);
    registrarError({
      mensaje: "arranque_fallido",
      error: "no conecta con postgres://u:clave@db/x para ana@ejemplo.org",
    });
    expect(salida).toHaveBeenCalledTimes(1);
    const linea = String(salida.mock.calls[0]?.[0]);
    const o = JSON.parse(linea);
    expect(o.nivel).toBe("error");
    expect(o.mensaje).toBe("arranque_fallido");
    expect(linea).not.toMatch(/clave|ana@/);
  });
  it("el aviso sale por console.warn", () => {
    const salida = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    registrarAviso({ evento: "x", estado: 400 });
    expect(JSON.parse(String(salida.mock.calls[0]?.[0]))).toMatchObject({
      nivel: "aviso",
      estado: 400,
    });
  });
});

/** Todos los .ts de una carpeta (recursivo). */
function ficheros(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? ficheros(p) : p.endsWith(".ts") ? [p] : [];
  });
}

describe("guardia de arquitectura", () => {
  it("el código del servidor NO usa console.* directamente: todo pasa por registro.ts", () => {
    const base = join(process.cwd(), "src/servidor");
    const infractores = ficheros(base)
      .filter((f) => !f.endsWith("registro.ts") && !f.includes("/cli/"))
      .filter((f) => /\bconsole\.(log|error|warn|info|debug)\b/.test(readFileSync(f, "utf8")));
    expect(infractores).toEqual([]);
  });
});
