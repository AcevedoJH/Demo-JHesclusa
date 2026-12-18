/**
 * Encryption vault with TWO keys ("envelope encryption"):
 *
 *  - MASTER KEY (KEK): comes from the `ProveedorSecretos` (`ENCRYPTION_KEY`). Today it lives on the server;
 *    later it will live in a remote guardian (a Worker) and only the provider will change.
 *  - DATA KEY (DEK): random, stored in the database ALREADY ENCRYPTED (wrapped) with the master
 *    key. It is the key that actually encrypts the users' secrets (tokens, etc.).
 *
 * Advantages:
 *  - Stealing the database (or a copy of it) is useless without the master key.
 *  - Changing the master key (rotating it, or moving it to the guardian) only requires re-wrapping ONE data
 *    key; there is no need to re-encrypt every secret.
 *  - The data key only exists unencrypted in the process memory (RAM), never on disk.
 */
import type { ProveedorSecretos } from "./proveedor";
import { claveDesdeBase64, cifrar, descifrar, generarClave } from "./cifrado";

/** Where the already-wrapped data key is stored (in production, a PostgreSQL table). */
export interface AlmacenClaveDatos {
  /** Returns the wrapped data key, or `null` if it does not exist yet. */
  leer(): Promise<string | null>;
  /**
   * Stores `envuelta` ONLY if there is none yet and returns whichever one ends up stored. This way, if two
   * processes start at the same time for the first time, both end up using the SAME data key.
   */
  guardarSiNoExiste(envuelta: string): Promise<string>;
  /** Replaces the wrapped key (when the master key is rotated). */
  reemplazar(envuelta: string): Promise<void>;
}

/** Text that binds the data key to its purpose: something encrypted for one use cannot be used elsewhere. */
const CONTEXTO_DEK = "jah:clave-de-datos:v1";

export class Boveda {
  /** The data key in the clear: ONLY in memory. `null` until `iniciar()` is called. */
  private dek: Buffer | null = null;

  constructor(
    private readonly proveedor: ProveedorSecretos,
    private readonly almacen: AlmacenClaveDatos,
  ) {}

  private async kek(): Promise<Buffer> {
    return claveDesdeBase64(await this.proveedor.obtener("ENCRYPTION_KEY"));
  }

  /** Loads the data key (or creates it the first time). Must be called once at startup. */
  async iniciar(): Promise<void> {
    const kek = await this.kek();
    let envuelta = await this.almacen.leer();
    if (envuelta === null) {
      // First time: a new data key is created and stored wrapped with the master key.
      const nueva = cifrar(kek, generarClave().toString("base64"), CONTEXTO_DEK);
      envuelta = await this.almacen.guardarSiNoExiste(nueva);
    }
    // If the master key is wrong, this fails here (the GCM tag does not match): startup is aborted.
    this.dek = Buffer.from(descifrar(kek, envuelta, CONTEXTO_DEK), "base64");
  }

  private clave(): Buffer {
    if (!this.dek) throw new Error("La bóveda no está iniciada: falta llamar a iniciar()");
    return this.dek;
  }

  /** Encrypts a secret. `contexto` binds the value to its place (e.g. `servidor:ID:token`). */
  cifrar(texto: string, contexto: string): string {
    return cifrar(this.clave(), texto, contexto);
  }

  descifrar(cifrado: string, contexto: string): string {
    return descifrar(this.clave(), cifrado, contexto);
  }

  /**
   * Master key rotation: wraps the SAME data key again with a new master key (base64 of 32 bytes).
   * Nothing else changes. Afterwards `ENCRYPTION_KEY` must be updated.
   */
  async rotarClaveMaestra(nuevaClaveBase64: string): Promise<void> {
    const nueva = claveDesdeBase64(nuevaClaveBase64);
    await this.almacen.reemplazar(cifrar(nueva, this.clave().toString("base64"), CONTEXTO_DEK));
  }
}
