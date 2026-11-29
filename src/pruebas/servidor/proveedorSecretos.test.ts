// @vitest-environment node
// Proveedor de secretos del entorno: variable normal, fichero («_FILE») y secreto que falta.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ErrorSecretoNoEncontrado } from "@/servidor/secretos/proveedor";
import { ProveedorSecretosEntorno } from "@/servidor/secretos/proveedorEntorno";

let carpeta = "";
beforeAll(async () => {
  carpeta = await mkdtemp(join(tmpdir(), "jah-secretos-"));
});
afterAll(async () => {
  await rm(carpeta, { recursive: true, force: true });
});

describe("ProveedorSecretosEntorno", () => {
  it("lee una variable de entorno normal", async () => {
    const p = new ProveedorSecretosEntorno({ BETTER_AUTH_SECRET: "valor" });
    expect(await p.obtener("BETTER_AUTH_SECRET")).toBe("valor");
  });

  it("lee de un fichero (secretos de Docker) y quita el salto de línea final; el fichero manda sobre la variable", async () => {
    const ruta = join(carpeta, "clave");
    await writeFile(ruta, "desde-fichero\n");
    const p = new ProveedorSecretosEntorno({
      ENCRYPTION_KEY: "variable",
      ENCRYPTION_KEY_FILE: ruta,
    });
    expect(await p.obtener("ENCRYPTION_KEY")).toBe("desde-fichero");
  });

  it("si falta, lanza un error que dice QUÉ falta pero nunca revela valores", async () => {
    const p = new ProveedorSecretosEntorno({ ENCRYPTION_KEY: "" });
    await expect(p.obtener("ENCRYPTION_KEY")).rejects.toBeInstanceOf(ErrorSecretoNoEncontrado);
    await expect(p.obtener("BETTER_AUTH_SECRET")).rejects.toThrow("BETTER_AUTH_SECRET");
  });
});
