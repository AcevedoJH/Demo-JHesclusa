/**
 * Pruebas del cliente del latido (despliegue/guardian-latido.mjs): construye la petición que espera el guardián
 * (doc 40 §7–§8), lee los secretos de ficheros con permisos estrictos y los limpia con `trim`.
 */
import { createHash, createHmac } from "node:crypto";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

// Import dinámico por variable: es un .mjs de despliegue sin tipos (TypeScript no lo analiza).
const ruta = "../../../despliegue/guardian-latido.mjs";
const modulo = (await import(/* @vite-ignore */ ruta)) as {
  RUTA_LATIDO: string;
  firmar(s: string, m: string, n: string, met: string, r: string, c: Buffer): string;
  construirPeticion(a: Record<string, unknown>): {
    url: string;
    cuerpo: Buffer;
    cabeceras: Record<string, string>;
  };
  leerSecreto(carpeta: string, nombre: string): string;
  latir(env: Record<string, string>, f: typeof fetch): Promise<number>;
};

const carpetas: string[] = [];
afterEach(() => {
  while (carpetas.length) rmSync(carpetas.pop()!, { recursive: true, force: true });
});

function carpetaConSecretos(modo = 0o600, valores?: Record<string, string>): string {
  const c = mkdtempSync(join(tmpdir(), "latido-"));
  carpetas.push(c);
  const v = valores ?? {
    "guardian_access_client_id.txt": "abc123.access\n",
    "guardian_access_client_secret.txt": "  secreto-access  \r\n",
    "guardian_signing_secret.txt": "s".repeat(40) + "\n",
  };
  for (const [n, t] of Object.entries(v)) {
    writeFileSync(join(c, n), t);
    chmodSync(join(c, n), modo);
  }
  return c;
}

describe("firma y petición del latido", () => {
  it("firma con la cadena canónica del guardián (cálculo independiente)", () => {
    const cuerpo = Buffer.from('{"source":"servidor"}');
    const esperada =
      "v1=" +
      createHmac("sha256", "k".repeat(32))
        .update(
          [
            "jh-guardian-v1",
            "1700000000",
            "n".repeat(16),
            "POST",
            "/v1/heartbeat",
            createHash("sha256").update(cuerpo).digest("hex"),
          ].join("\n"),
        )
        .digest("hex");
    expect(
      modulo.firmar("k".repeat(32), "1700000000", "n".repeat(16), "POST", "/v1/heartbeat", cuerpo),
    ).toBe(esperada);
  });

  it("construye URL, cuerpo y cabeceras exigidos (Access + X-Jh-*)", () => {
    const p = modulo.construirPeticion({
      url: "https://guardian.ejemplo.dev///",
      idAccess: "id.access",
      secretoAccess: "sec",
      secretoFirma: "f".repeat(40),
      ahora: 1_700_000_000,
      nonce: "a".repeat(32),
    });
    expect(p.url).toBe("https://guardian.ejemplo.dev/v1/heartbeat");
    expect(JSON.parse(p.cuerpo.toString())).toEqual({ source: "servidor" });
    expect(p.cabeceras).toMatchObject({
      "cf-access-client-id": "id.access",
      "cf-access-client-secret": "sec",
      "x-jh-key-id": "current",
      "x-jh-timestamp": "1700000000",
      "x-jh-nonce": "a".repeat(32),
    });
    expect(p.cabeceras["x-jh-signature"]).toMatch(/^v1=[0-9a-f]{64}$/);
    // El nonce cumple el formato del guardián (16–64 de [A-Za-z0-9_-]).
    expect(p.cabeceras["x-jh-nonce"]).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
  });
});

describe("lectura de secretos", () => {
  it("limpia espacios y saltos de línea", () => {
    const c = carpetaConSecretos();
    expect(modulo.leerSecreto(c, "guardian_access_client_secret.txt")).toBe("secreto-access");
    expect(modulo.leerSecreto(c, "guardian_access_client_id.txt")).toBe("abc123.access");
  });

  it("se niega con permisos abiertos a otros usuarios", () => {
    const c = carpetaConSecretos(0o644);
    expect(() => modulo.leerSecreto(c, "guardian_signing_secret.txt")).toThrow(/permisos/);
  });

  it("se niega con un fichero vacío o inexistente", () => {
    const c = carpetaConSecretos(0o600, { "guardian_signing_secret.txt": " \n" });
    expect(() => modulo.leerSecreto(c, "guardian_signing_secret.txt")).toThrow(/vacío/);
    expect(() => modulo.leerSecreto(c, "no_existe")).toThrow();
  });
});

describe("latir()", () => {
  it("manda un POST firmado y devuelve el estado", async () => {
    const c = carpetaConSecretos();
    let visto: { url: string; init: RequestInit } | undefined;
    const falso = (async (url: string, init: RequestInit) => {
      visto = { url, init };
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    const estado = await modulo.latir({ SECRETOS_DIR: c, GUARDIAN_URL: " https://g.dev/ " }, falso);
    expect(estado).toBe(200);
    expect(visto!.url).toBe("https://g.dev/v1/heartbeat");
    expect(visto!.init.method).toBe("POST");
    const h = visto!.init.headers as Record<string, string>;
    expect(h["cf-access-client-secret"]).toBe("secreto-access");
  });
});
