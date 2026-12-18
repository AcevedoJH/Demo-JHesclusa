/**
 * Password hashing with ARGON2ID: the algorithm OWASP recommends today.
 *
 * A password is NEVER stored: its "hash" is stored, a fingerprint that cannot be reversed. Argon2id is
 * deliberately slow and memory-hungry, so trying millions of stolen passwords is very expensive.
 * Parameters = the minimum configuration OWASP recommends (19 MiB of memory, 2 passes, 1 thread).
 * Each hash carries its own random "salt" and its parameters, so they can be raised in the future without
 * invalidating old hashes.
 */
import { hash, verify } from "@node-rs/argon2";

const OPCIONES = {
  // 2 = Argon2id (in the library it is a "const enum", which cannot be imported with isolatedModules).
  algorithm: 2,
  memoryCost: 19_456, // KiB (19 MiB)
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashContrasena(contrasena: string): Promise<string> {
  return hash(contrasena, OPCIONES);
}

/** `true` if the password matches the hash. Never throws on a corrupted hash: it returns `false`. */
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
