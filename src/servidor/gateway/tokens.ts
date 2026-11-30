/**
 * Tokens de gateway: la credencial con la que Claude Code llega a los servidores MCP a través del panel
 * (doc 02, ADR-011). NO es una credencial de Anthropic: la autenticación frente a Anthropic la gestiona
 * Claude Code con la cuenta de la persona.
 *
 * Reglas:
 *  - El valor completo se genera aquí, se devuelve UNA sola vez al crearlo y NO se guarda: en la base de
 *    datos solo queda su HUELLA (SHA-256).
 *  - Es aleatorio de 256 bits, así que una huella rápida (SHA-256) basta: no hay nada que adivinar por
 *    fuerza bruta (a diferencia de una contraseña de persona, que sí lleva argon2id).
 *  - El prefijo `jhes_` solo sirve para que el token sea reconocible (en un escáner de secretos, por ejemplo).
 */
import { createHash, randomBytes } from "node:crypto";

export const PREFIJO_TOKEN = "jhes_";

/** Un token nuevo: prefijo + 32 bytes aleatorios en base64url (43 caracteres). */
export function generarToken(): string {
  return PREFIJO_TOKEN + randomBytes(32).toString("base64url");
}

/** La huella (SHA-256 en hexadecimal) que se guarda y con la que se busca el token. */
export function huellaDe(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
