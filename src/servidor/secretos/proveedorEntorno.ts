/**
 * "Local" secrets provider: reads them from the process environment.
 *
 * Two forms, in this order:
 *  1. `NAME_FILE=/path/to/file`: the file's content is read (the "Docker secrets" pattern: the value never
 *     appears in `docker inspect` nor in the list of variables).
 *  2. `NAME=value`: a normal environment variable (handy in development).
 *
 * In production, form 1 is recommended, with files of permissions 600.
 */
import { readFile } from "node:fs/promises";
import { ErrorSecretoNoEncontrado, type NombreSecreto, type ProveedorSecretos } from "./proveedor";

export class ProveedorSecretosEntorno implements ProveedorSecretos {
  constructor(private readonly env: Record<string, string | undefined> = process.env) {}

  async obtener(nombre: NombreSecreto): Promise<string> {
    const ruta = this.env[`${nombre}_FILE`];
    if (ruta) {
      // Trailing line breaks, which editors often add, are removed.
      const valor = (await readFile(ruta, "utf8")).replace(/[\r\n]+$/, "");
      if (valor !== "") return valor;
    }
    const valor = this.env[nombre];
    if (valor !== undefined && valor !== "") return valor;
    throw new ErrorSecretoNoEncontrado(nombre);
  }
}
