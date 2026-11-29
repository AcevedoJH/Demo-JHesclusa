/**
 * Bóveda de cifrado con DOS claves («cifrado de sobre», doc 24 §5, patrón B):
 *
 *  - CLAVE MAESTRA (KEK): sale del `ProveedorSecretos` (`ENCRYPTION_KEY`). Hoy vive en tu servidor;
 *    en el hito 2 vivirá en el guardián (Worker) y solo cambiará el proveedor.
 *  - CLAVE DE DATOS (DEK): aleatoria, se guarda en la base de datos YA CIFRADA (envuelta) con la
 *    clave maestra. Es la que cifra de verdad los secretos de los usuarios (tokens, etc.).
 *
 * Ventajas:
 *  - Robar la base de datos (o una copia) NO sirve de nada sin la clave maestra.
 *  - Cambiar la clave maestra (rotarla, o moverla al guardián) solo obliga a re-envolver UNA clave
 *    de datos; no hay que volver a cifrar cada secreto.
 *  - La clave de datos solo existe sin cifrar en la memoria (RAM) del proceso, nunca en disco.
 */
import type { ProveedorSecretos } from "./proveedor";
import { claveDesdeBase64, cifrar, descifrar, generarClave } from "./cifrado";

/** Dónde se guarda la clave de datos ya envuelta (en producción, una tabla de PostgreSQL). */
export interface AlmacenClaveDatos {
  /** Devuelve la clave de datos envuelta, o `null` si todavía no existe. */
  leer(): Promise<string | null>;
  /**
   * Guarda `envuelta` SOLO si aún no hay ninguna y devuelve la que quede guardada. Así, si dos
   * procesos arrancan a la vez por primera vez, ambos acaban usando la MISMA clave de datos.
   */
  guardarSiNoExiste(envuelta: string): Promise<string>;
  /** Sustituye la clave envuelta (al rotar la clave maestra). */
  reemplazar(envuelta: string): Promise<void>;
}

/** Texto que ata la clave de datos a su función: no se puede usar una cosa cifrada en otro sitio. */
const CONTEXTO_DEK = "jah:clave-de-datos:v1";

export class Boveda {
  /** La clave de datos en claro: SOLO en memoria. `null` hasta que se llama a `iniciar()`. */
  private dek: Buffer | null = null;

  constructor(
    private readonly proveedor: ProveedorSecretos,
    private readonly almacen: AlmacenClaveDatos,
  ) {}

  private async kek(): Promise<Buffer> {
    return claveDesdeBase64(await this.proveedor.obtener("ENCRYPTION_KEY"));
  }

  /** Carga la clave de datos (o la crea la primera vez). Hay que llamarla una vez al arrancar. */
  async iniciar(): Promise<void> {
    const kek = await this.kek();
    let envuelta = await this.almacen.leer();
    if (envuelta === null) {
      // Primera vez: se crea una clave de datos nueva y se guarda envuelta con la maestra.
      const nueva = cifrar(kek, generarClave().toString("base64"), CONTEXTO_DEK);
      envuelta = await this.almacen.guardarSiNoExiste(nueva);
    }
    // Si la clave maestra no es la correcta, aquí falla (la etiqueta de GCM no cuadra): arranque abortado.
    this.dek = Buffer.from(descifrar(kek, envuelta, CONTEXTO_DEK), "base64");
  }

  private clave(): Buffer {
    if (!this.dek) throw new Error("La bóveda no está iniciada: falta llamar a iniciar()");
    return this.dek;
  }

  /** Cifra un secreto. `contexto` ata el valor a su sitio (p. ej. `servidor:ID:token`). */
  cifrar(texto: string, contexto: string): string {
    return cifrar(this.clave(), texto, contexto);
  }

  descifrar(cifrado: string, contexto: string): string {
    return descifrar(this.clave(), cifrado, contexto);
  }

  /**
   * Rotación de la clave maestra: vuelve a envolver la MISMA clave de datos con una clave maestra
   * nueva (base64 de 32 bytes). Nada más cambia. Después hay que actualizar `ENCRYPTION_KEY`.
   */
  async rotarClaveMaestra(nuevaClaveBase64: string): Promise<void> {
    const nueva = claveDesdeBase64(nuevaClaveBase64);
    await this.almacen.reemplazar(cifrar(nueva, this.clave().toString("base64"), CONTEXTO_DEK));
  }
}
