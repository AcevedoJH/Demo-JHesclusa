/**
 * Proveedor de secretos «local» (el de la Fase 2, doc 24 §11): los lee del entorno del proceso.
 *
 * Dos formas, por este orden:
 *  1. `NOMBRE_FILE=/ruta/al/fichero`: se lee el contenido del fichero (patrón de los «secretos de
 *     Docker»: el valor nunca aparece en `docker inspect` ni en la lista de variables).
 *  2. `NOMBRE=valor`: variable de entorno normal (cómodo en desarrollo).
 *
 * En producción se recomienda la forma 1 con ficheros de permisos 600 (doc 06, doc 08).
 */
import { readFile } from "node:fs/promises";
import { ErrorSecretoNoEncontrado, type NombreSecreto, type ProveedorSecretos } from "./proveedor";

export class ProveedorSecretosEntorno implements ProveedorSecretos {
  constructor(private readonly env: Record<string, string | undefined> = process.env) {}

  async obtener(nombre: NombreSecreto): Promise<string> {
    const ruta = this.env[`${nombre}_FILE`];
    if (ruta) {
      // Se quitan los saltos de línea del final que suelen añadir los editores.
      const valor = (await readFile(ruta, "utf8")).replace(/[\r\n]+$/, "");
      if (valor !== "") return valor;
    }
    const valor = this.env[nombre];
    if (valor !== undefined && valor !== "") return valor;
    throw new ErrorSecretoNoEncontrado(nombre);
  }
}
