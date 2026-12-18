// @vitest-environment node
// Vault (envelope encryption): the data key is stored wrapped and lives only in RAM.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { almacenClaveDatosBd } from "@/servidor/bd/almacenClaveDatos";
import { clavesDatos } from "@/servidor/bd/esquema";
import type { Bd } from "@/servidor/bd/tipos";
import { Boveda } from "@/servidor/secretos/boveda";
import { generarClave } from "@/servidor/secretos/cifrado";
import { ProveedorSecretosEntorno } from "@/servidor/secretos/proveedorEntorno";
import { crearBdPrueba } from "./bdPrueba";

let bd: Bd;
let cerrar: () => Promise<void>;
beforeEach(async () => ({ bd, cerrar } = await crearBdPrueba()));
afterEach(() => cerrar());

const kek = () => generarClave().toString("base64");
const proveedor = (clave: string) => new ProveedorSecretosEntorno({ ENCRYPTION_KEY: clave });
const nueva = (clave: string) => new Boveda(proveedor(clave), almacenClaveDatosBd(bd));

describe("Boveda", () => {
  it("cifra y descifra; el valor guardado no contiene el secreto; el contexto ata el valor a su sitio", async () => {
    const b = nueva(kek());
    await b.iniciar();
    const cifrado = b.cifrar("token-instagram", "servidor:1:token");
    expect(cifrado).not.toContain("token-instagram");
    expect(b.descifrar(cifrado, "servidor:1:token")).toBe("token-instagram");
    expect(() => b.descifrar(cifrado, "servidor:2:token")).toThrow();
  });

  it("no se puede usar sin iniciar", () => {
    expect(() => nueva(kek()).cifrar("x", "c")).toThrow(/iniciada/);
  });

  it("la clave de datos se crea una sola vez: al reiniciar (otro proceso) se recupera la misma", async () => {
    const clave = kek();
    const a = nueva(clave);
    await a.iniciar();
    const cifrado = a.cifrar("secreto", "c");
    const b = nueva(clave); // "restart": another vault, same database and same master key
    await b.iniciar();
    expect(b.descifrar(cifrado, "c")).toBe("secreto");
    expect(await bd.select().from(clavesDatos)).toHaveLength(1);
  });

  it("en la base de datos la clave de datos está ENVUELTA (nunca en claro)", async () => {
    const b = nueva(kek());
    await b.iniciar();
    const [fila] = await bd.select().from(clavesDatos).where(eq(clavesDatos.id, "principal"));
    expect(fila.claveEnvuelta.startsWith("v1.")).toBe(true);
  });

  it("dos procesos que arrancan a la vez acaban con la MISMA clave de datos", async () => {
    const clave = kek();
    const [a, b] = [nueva(clave), nueva(clave)];
    await Promise.all([a.iniciar(), b.iniciar()]);
    expect(b.descifrar(a.cifrar("x", "c"), "c")).toBe("x");
  });

  it("con una clave maestra equivocada el arranque se aborta", async () => {
    await nueva(kek()).iniciar();
    await expect(nueva(kek()).iniciar()).rejects.toThrow(/No se pudo descifrar/);
  });

  it("rotar la clave maestra no obliga a volver a cifrar los secretos", async () => {
    const vieja = kek();
    const nuevaClave = kek();
    const a = nueva(vieja);
    await a.iniciar();
    const cifrado = a.cifrar("secreto", "c");
    await a.rotarClaveMaestra(nuevaClave);
    // With the new master key the SAME encrypted value still works; with the old one, it no longer starts.
    const b = nueva(nuevaClave);
    await b.iniciar();
    expect(b.descifrar(cifrado, "c")).toBe("secreto");
    await expect(nueva(vieja).iniciar()).rejects.toThrow();
  });
});
