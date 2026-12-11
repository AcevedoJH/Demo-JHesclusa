// @vitest-environment node
/**
 * Pruebas de la copia diaria de la base de datos (despliegue/copia-bd.mjs): clave pública, nombres y carpetas,
 * firma de la petición al guardián, cifrado real con `age` (ida y vuelta) y el recorrido completo con red simulada.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const ruta = "../../../despliegue/copia-bd.mjs";
const rutaLatido = "../../../despliegue/guardian-latido.mjs";
type Lanzador = (c: string, a: string[], o: object) => ReturnType<typeof spawn>;
const m = (await import(/* @vite-ignore */ ruta)) as {
  validarClavePublica(v: string): string;
  nombreCopia(f: Date): string;
  prefijosDelDia(f: Date): string[];
  construirPresign(a: Record<string, unknown>): {
    url: string;
    cuerpo: Buffer;
    cabeceras: Record<string, string>;
  };
  volcarYCifrar(a: Record<string, unknown>): Promise<void>;
  comprobarCifrado(r: string): number;
  copiar(e: Record<string, string>, f: typeof fetch, l?: Lanzador): Promise<{ bytes: number }>;
};
const latido = (await import(/* @vite-ignore */ rutaLatido)) as {
  construirPeticion(a: Record<string, unknown>): { cuerpo: Buffer };
  leerUltimaCopia(c: string): { last_at: number; size_bytes: number } | null;
};

const PUBLICA = "age18znn4vrh4hdw5cqh5hv09xrvsrdsy367zlkg5gpaxp7qdt5ejvpq5upq27";
const tieneAge = spawnSync("age", ["--version"]).status === 0;
const carpetas: string[] = [];
const nueva = () => {
  const c = mkdtempSync(join(tmpdir(), "copia-"));
  carpetas.push(c);
  return c;
};
afterEach(() => {
  while (carpetas.length) rmSync(carpetas.pop()!, { recursive: true, force: true });
});

/** Sustituye `docker exec … pg_dump` por un proceso que escribe un volcado falso; `age` es el de verdad. */
const lanzadorFalso =
  (volcado: string, codigo = 0): Lanzador =>
  (cmd, args, o) =>
    cmd === "docker"
      ? spawn(
          "node",
          ["-e", `process.stdout.write(${JSON.stringify(volcado)});process.exit(${codigo})`],
          o,
        )
      : spawn(cmd, args, o);

describe("clave pública", () => {
  it("acepta una age1… válida y rechaza la privada y los despropósitos", () => {
    expect(m.validarClavePublica(PUBLICA + "\n")).toBe(PUBLICA);
    expect(() => m.validarClavePublica("AGE-SECRET-KEY-1ABCDEF")).toThrow(/PRIVADA/);
    expect(() => m.validarClavePublica("")).toThrow();
    expect(() => m.validarClavePublica("age1corta")).toThrow();
  });
});

describe("nombre y carpetas", () => {
  it("el nombre cumple el formato del guardián y las carpetas siguen la política (doc 22)", () => {
    const f = new Date(Date.UTC(2027, 0, 3, 3, 30)); // domingo 3 de enero
    expect(m.nombreCopia(f)).toBe("2027-01-03-0330.pgdump.age");
    expect(m.nombreCopia(f)).toMatch(/^[A-Za-z0-9][A-Za-z0-9._-]{0,114}\.age$/);
    expect(m.prefijosDelDia(f)).toEqual(["db/daily", "db/weekly"]);
    expect(m.prefijosDelDia(new Date(Date.UTC(2027, 0, 4)))).toEqual(["db/daily"]); // lunes
    expect(m.prefijosDelDia(new Date(Date.UTC(2027, 7, 1)))).toEqual([
      "db/daily",
      "db/weekly",
      "db/monthly",
    ]); // domingo y día 1
    expect(m.prefijosDelDia(new Date(Date.UTC(2027, 2, 1)))).toEqual(["db/daily", "db/monthly"]); // lunes día 1
  });
});

describe("petición al guardián", () => {
  it("firma con el secreto de storage la cadena canónica y lleva las cabeceras de Access", () => {
    const p = m.construirPresign({
      url: "https://g.test/",
      idAccess: "id.access",
      secretoAccess: "sec",
      secretoFirma: "f".repeat(40),
      prefijo: "db/daily",
      nombre: "2027-01-04-0330.pgdump.age",
      tamano: 1234,
      ahora: 1_800_000_000,
      nonce: "abcd",
    });
    expect(p.url).toBe("https://g.test/v1/storage/presign-upload");
    expect(JSON.parse(p.cuerpo.toString())).toEqual({
      prefix: "db/daily",
      name: "2027-01-04-0330.pgdump.age",
      size: 1234,
    });
    const hash = createHash("sha256").update(p.cuerpo).digest("hex");
    const cadena = [
      "jh-guardian-v1",
      "1800000000",
      "abcd",
      "POST",
      "/v1/storage/presign-upload",
      hash,
    ].join("\n");
    expect(p.cabeceras["x-jh-signature"]).toBe(
      "v1=" + createHmac("sha256", "f".repeat(40)).update(cadena).digest("hex"),
    );
    expect(p.cabeceras["cf-access-client-id"]).toBe("id.access");
  });
});

describe.skipIf(!tieneAge)("cifrado real con age", () => {
  it("el volcado sale cifrado y solo la clave privada lo abre", async () => {
    const d = nueva();
    const gen = spawnSync("age-keygen", [], { encoding: "utf8" });
    const privada = /AGE-SECRET-KEY-\S+/.exec(gen.stdout)![0];
    const publica = /age1\S+/.exec(gen.stderr + gen.stdout)![0];
    const destino = join(d, "c.pgdump.age");
    await m.volcarYCifrar({
      contenedor: "x",
      usuario: "u",
      base: "b",
      publica,
      destino,
      lanzar: lanzadorFalso("VOLCADO-SECRETO"),
    });
    expect(m.comprobarCifrado(destino)).toBeGreaterThan(0);
    expect(readFileSync(destino).includes("VOLCADO-SECRETO")).toBe(false);
    const clave = join(d, "k.txt");
    writeFileSync(clave, privada + "\n");
    const claro = spawnSync("age", ["-d", "-i", clave, destino], { encoding: "utf8" });
    expect(claro.stdout).toBe("VOLCADO-SECRETO");
  });

  it("si pg_dump falla, la copia falla (no se sube un archivo a medias)", async () => {
    const d = nueva();
    await expect(
      m.volcarYCifrar({
        contenedor: "x",
        usuario: "u",
        base: "b",
        publica: PUBLICA,
        destino: join(d, "c.age"),
        lanzar: lanzadorFalso("x", 3),
      }),
    ).rejects.toThrow(/pg_dump falló/);
  });

  it("recorrido completo: sube a cada carpeta, apunta la última copia y no deja nada en disco", async () => {
    const secretos = nueva();
    const copias = join(nueva(), "copias");
    for (const [n, v] of [
      ["guardian_access_client_id.txt", "id.access\n"],
      ["guardian_access_client_secret.txt", "sec\n"],
      ["storage_signing_secret.txt", "s".repeat(40) + "\n"],
    ] as const) {
      writeFileSync(join(secretos, n), v);
      chmodSync(join(secretos, n), 0o600);
    }
    const llamadas: { url: string; metodo: string; cuerpo?: string }[] = [];
    const falsoFetch = (async (url: string, init: RequestInit) => {
      llamadas.push({
        url,
        metodo: String(init.method),
        cuerpo: init.body ? String(init.body).slice(0, 0) : undefined,
      });
      if (String(url).includes("/v1/storage/presign-upload"))
        return new Response(
          JSON.stringify({
            url: "https://r2.test/subir?firma=zzz",
            quota: { percent: 1, level: "ok" },
          }),
          { status: 200 },
        );
      return new Response(null, { status: 200 });
    }) as unknown as typeof fetch;
    const r = await m.copiar(
      {
        SECRETOS_DIR: secretos,
        COPIAS_DIR: copias,
        AGE_PUBLICA: PUBLICA,
        GUARDIAN_URL: "https://g.test",
      },
      falsoFetch,
      lanzadorFalso("datos de la base"),
    );
    const subidas = llamadas.filter((l) => l.metodo === "PUT");
    expect(subidas.length).toBeGreaterThanOrEqual(1); // diaria, y semanal/mensual según el día
    expect(llamadas.filter((l) => l.metodo === "POST")).toHaveLength(subidas.length);
    const anotada = JSON.parse(readFileSync(join(copias, "ultima-copia.json"), "utf8"));
    expect(anotada.size_bytes).toBe(r.bytes);
    expect(latido.leerUltimaCopia(copias)).toEqual(anotada);
    expect(readdirSync(copias)).toEqual(["ultima-copia.json"]); // el archivo cifrado temporal se borró
  });

  it("sin permisos 600 en los secretos, se niega", async () => {
    const secretos = nueva();
    mkdirSync(secretos, { recursive: true });
    writeFileSync(join(secretos, "guardian_access_client_id.txt"), "x");
    chmodSync(join(secretos, "guardian_access_client_id.txt"), 0o644);
    await expect(
      m.copiar(
        { SECRETOS_DIR: secretos, COPIAS_DIR: nueva(), AGE_PUBLICA: PUBLICA },
        fetch,
        lanzadorFalso("x"),
      ),
    ).rejects.toThrow(/permisos/);
  });
});

describe("el latido lleva los datos de la última copia", () => {
  it("con ultima-copia.json los incluye; sin él (o roto) late sin copia", () => {
    const base = {
      url: "https://g.test",
      idAccess: "i",
      secretoAccess: "s",
      secretoFirma: "f",
      ahora: 1,
      nonce: "n",
    };
    expect(JSON.parse(latido.construirPeticion(base).cuerpo.toString())).toEqual({
      source: "servidor",
    });
    const b = { last_at: 1_800_000_000, size_bytes: 500 };
    expect(JSON.parse(latido.construirPeticion({ ...base, backup: b }).cuerpo.toString())).toEqual({
      source: "servidor",
      backup: b,
    });
    const d = nueva();
    expect(latido.leerUltimaCopia(d)).toBeNull();
    writeFileSync(join(d, "ultima-copia.json"), "{roto");
    expect(latido.leerUltimaCopia(d)).toBeNull();
    writeFileSync(join(d, "ultima-copia.json"), JSON.stringify(b));
    expect(latido.leerUltimaCopia(d)).toEqual(b);
    expect(existsSync(join(d, "ultima-copia.json"))).toBe(true);
  });
});
