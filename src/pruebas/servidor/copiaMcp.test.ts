// @vitest-environment node
/**
 * Pruebas de la copia diaria de la base del MCP multiuso (despliegue/copia-mcp.mjs): nombre y carpeta, cifrado real con
 * `age`, fallo limpio si la copia de SQLite falla, recorrido completo con red simulada y el segundo latido (`mcp`).
 */
import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const ruta = "../../../despliegue/copia-mcp.mjs";
const rutaLatido = "../../../despliegue/guardian-latido.mjs";
type Lanzador = (c: string, a: string[], o: object) => ReturnType<typeof spawn>;
const m = (await import(/* @vite-ignore */ ruta)) as {
  PREFIJO_MCP: string;
  nombreCopiaMcp(f: Date): string;
  copiarYCifrar(a: Record<string, unknown>): Promise<void>;
  copiar(
    e: Record<string, string>,
    f: typeof fetch,
    l?: Lanzador,
  ): Promise<{ bytes: number; nombre: string }>;
};
const latido = (await import(/* @vite-ignore */ rutaLatido)) as {
  construirPeticion(a: Record<string, unknown>): { cuerpo: Buffer };
  leerUltimaCopia(c: string, a?: string): { last_at: number; size_bytes: number } | null;
  latirMcp(e: Record<string, string>, f: typeof fetch): Promise<number | null>;
};

const PUBLICA = "age18znn4vrh4hdw5cqh5hv09xrvsrdsy367zlkg5gpaxp7qdt5ejvpq5upq27";
const tieneAge = spawnSync("age", ["--version"]).status === 0;
const carpetas: string[] = [];
const nueva = () => {
  const c = mkdtempSync(join(tmpdir(), "copia-mcp-"));
  carpetas.push(c);
  return c;
};
afterEach(() => {
  while (carpetas.length) rmSync(carpetas.pop()!, { recursive: true, force: true });
});

/** Sustituye `docker exec … copiaSqliteCli` por un proceso que escribe «datos» en stdout; `age` es el de verdad. */
const lanzadorFalso =
  (datos: string, codigo = 0): Lanzador =>
  (cmd, args, o) =>
    cmd === "docker"
      ? spawn(
          "node",
          ["-e", `process.stdout.write(${JSON.stringify(datos)});process.exit(${codigo})`],
          o,
        )
      : spawn(cmd, args, o);

function secretosOk(): string {
  const d = nueva();
  for (const [n, v] of [
    ["guardian_access_client_id.txt", "id.access\n"],
    ["guardian_access_client_secret.txt", "sec\n"],
    ["storage_signing_secret.txt", "s".repeat(40) + "\n"],
    ["guardian_signing_secret.txt", "g".repeat(40) + "\n"],
  ] as const) {
    writeFileSync(join(d, n), v);
    chmodSync(join(d, n), 0o600);
  }
  return d;
}

describe("nombre y carpeta", () => {
  it("el nombre cumple el formato del guardián (.age, UTC) y la carpeta es mcp/daily", () => {
    const n = m.nombreCopiaMcp(new Date("2027-01-15T03:05:09Z"));
    expect(n).toBe("2027-01-15-0305.sqlite.age");
    expect(n).toMatch(/^[A-Za-z0-9][A-Za-z0-9._-]{0,114}\.age$/); // el mismo formato que exige el Worker
    expect(m.PREFIJO_MCP).toBe("mcp/daily");
  });
});

describe.skipIf(!tieneAge)("cifrado real con age", () => {
  it("la copia sale cifrada y solo la clave privada la abre", async () => {
    const d = nueva();
    const gen = spawnSync("age-keygen", [], { encoding: "utf8" });
    const privada = /AGE-SECRET-KEY-\S+/.exec(gen.stdout)![0];
    const publica = /age1\S+/.exec(gen.stderr + gen.stdout)![0];
    const destino = join(d, "c.sqlite.age");
    await m.copiarYCifrar({
      contenedor: "x",
      publica,
      destino,
      lanzar: lanzadorFalso("SQLITE-SECRETO"),
    });
    expect(readFileSync(destino).includes("SQLITE-SECRETO")).toBe(false);
    const clave = join(d, "k.txt");
    writeFileSync(clave, privada + "\n");
    const claro = spawnSync("age", ["-d", "-i", clave, destino], { encoding: "utf8" });
    expect(claro.stdout).toBe("SQLITE-SECRETO");
  });

  it("si la copia de SQLite falla, la copia falla (no se sube un archivo a medias)", async () => {
    const d = nueva();
    await expect(
      m.copiarYCifrar({
        contenedor: "x",
        publica: PUBLICA,
        destino: join(d, "c.age"),
        lanzar: lanzadorFalso("x", 1),
      }),
    ).rejects.toThrow(/copia de SQLite falló/);
  });

  it("recorrido completo: sube a mcp/daily, apunta ultima-copia-mcp.json y no deja nada en disco", async () => {
    const secretos = secretosOk();
    const copias = join(nueva(), "copias");
    const llamadas: { url: string; metodo: string; cuerpo: string }[] = [];
    const falsoFetch = (async (url: string, init: RequestInit) => {
      llamadas.push({
        url,
        metodo: String(init.method),
        cuerpo: init.method === "POST" ? String(init.body) : "",
      });
      if (String(url).includes("/v1/storage/presign-upload"))
        return new Response(
          JSON.stringify({ url: "https://r2.test/subir?firma=zzz", quota: { percent: 1 } }),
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
      lanzadorFalso("datos de la base del mcp"),
    );
    // Una sola subida, siempre a mcp/daily (la política de R2 la borra a los 8 días).
    expect(llamadas.filter((l) => l.metodo === "PUT")).toHaveLength(1);
    const peticion = JSON.parse(llamadas.find((l) => l.metodo === "POST")!.cuerpo);
    expect(peticion.prefix).toBe("mcp/daily");
    expect(peticion.name).toBe(r.nombre);
    expect(peticion.name).toMatch(/\.sqlite\.age$/);
    const anotada = JSON.parse(readFileSync(join(copias, "ultima-copia-mcp.json"), "utf8"));
    expect(anotada.size_bytes).toBe(r.bytes);
    expect(latido.leerUltimaCopia(copias, "ultima-copia-mcp.json")).toEqual(anotada);
    expect(readdirSync(copias)).toEqual(["ultima-copia-mcp.json"]); // el cifrado temporal se borró
    // No interfiere con la copia de la base del panel.
    expect(existsSync(join(copias, "ultima-copia.json"))).toBe(false);
  });
});

describe("segundo latido (source: mcp)", () => {
  it("sin ultima-copia-mcp.json no manda nada", async () => {
    let llamado = false;
    const f = (async () => {
      llamado = true;
      return new Response(null, { status: 200 });
    }) as unknown as typeof fetch;
    const r = await latido.latirMcp(
      { SECRETOS_DIR: secretosOk(), COPIAS_DIR: nueva(), GUARDIAN_URL: "https://g.test" },
      f,
    );
    expect(r).toBeNull();
    expect(llamado).toBe(false);
  });

  it("con la copia apuntada manda un latido con source mcp y los datos de la copia", async () => {
    const copias = nueva();
    writeFileSync(
      join(copias, "ultima-copia-mcp.json"),
      JSON.stringify({ last_at: 1797069554, size_bytes: 77824 }),
    );
    let cuerpo = "";
    const f = (async (_u: string, init: RequestInit) => {
      cuerpo = String(init.body);
      return new Response(null, { status: 200 });
    }) as unknown as typeof fetch;
    const r = await latido.latirMcp(
      { SECRETOS_DIR: secretosOk(), COPIAS_DIR: copias, GUARDIAN_URL: "https://g.test" },
      f,
    );
    expect(r).toBe(200);
    expect(JSON.parse(cuerpo)).toEqual({
      source: "mcp",
      backup: { last_at: 1797069554, size_bytes: 77824 },
    });
  });

  it("el latido normal sigue siendo source servidor", () => {
    const p = latido.construirPeticion({
      url: "https://g.test",
      idAccess: "i",
      secretoAccess: "s",
      secretoFirma: "f".repeat(32),
      ahora: 1,
      nonce: "n",
      backup: null,
    });
    expect(JSON.parse(p.cuerpo.toString())).toEqual({ source: "servidor" });
  });
});
