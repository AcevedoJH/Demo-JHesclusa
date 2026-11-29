/**
 * Hash de contraseñas con ARGON2ID (doc 06 T3, doc 20): el algoritmo recomendado hoy por OWASP.
 *
 * Una contraseña NUNCA se guarda: se guarda su «hash», una huella que no se puede deshacer. Argon2id es
 * deliberadamente lento y gasta memoria, para que probar millones de contraseñas robadas sea carísimo.
 * Parámetros = la configuración mínima que recomienda OWASP (19 MiB de memoria, 2 pasadas, 1 hilo).
 * Cada hash lleva su propia «sal» aleatoria y los parámetros, así que se pueden subir en el futuro sin
 * invalidar los hashes viejos.
 */
import { hash, verify } from "@node-rs/argon2";

const OPCIONES = {
  // 2 = Argon2id (en la librería es una «const enum», que no se puede importar con isolatedModules).
  algorithm: 2,
  memoryCost: 19_456, // KiB (19 MiB)
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashContrasena(contrasena: string): Promise<string> {
  return hash(contrasena, OPCIONES);
}

/** `true` si la contraseña corresponde al hash. Nunca lanza por un hash estropeado: devuelve `false`. */
export async function verificarContrasena(
  hashGuardado: string,
  contrasena: string,
): Promise<boolean> {
  try {
    return await verify(hashGuardado, contrasena);
  } catch {
    return false;
  }
}
