/**
 * Verification of the Forms Worker's signature. The Worker signs with HMAC-SHA256 the string
 * "timestamp \n POST \n path \n SHA-256(body)" (the SAME one built by `Worker-formularios-jhesclusa/src/panel.ts`; there is a
 * fixed test vector on both sides). Headers: `X-Jh-Timestamp`, `X-Jh-Signature` (`v1=`+hex), `X-Jh-Key-Id`.
 *
 * It is rejected (401, without saying which of the things failed) if the timestamp differs by more than ±5 minutes from the server's time,
 * if the requested key does not exist or if the signature does not match (constant-time comparison).
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const RUTA_FORMULARIOS_INTERNA = "/api/v1/internal/forms";
export const TOLERANCIA_MARCA_S = 300;

export interface ClavesFirma {
  actual: string;
  siguiente: string | null;
}

export function firmaEsperada(secreto: string, marca: string, cuerpo: string): string {
  const cadena = `${marca}\nPOST\n${RUTA_FORMULARIOS_INTERNA}\n${createHash("sha256").update(cuerpo).digest("hex")}`;
  return "v1=" + createHmac("sha256", secreto).update(cadena).digest("hex");
}

export type ResultadoFirma = "ok" | "marca_vieja" | "firma_mala";

export function verificarFirma(
  claves: ClavesFirma,
  cabeceras: Headers,
  cuerpo: string,
  ahoraMs: number = Date.now(),
): ResultadoFirma {
  const marca = cabeceras.get("x-jh-timestamp") ?? "";
  const recibida = cabeceras.get("x-jh-signature") ?? "";
  const idClave = cabeceras.get("x-jh-key-id") ?? "";
  if (!/^\d{9,12}$/.test(marca)) return "marca_vieja";
  if (Math.abs(ahoraMs / 1000 - Number(marca)) > TOLERANCIA_MARCA_S) return "marca_vieja";
  const secreto =
    idClave === "current" ? claves.actual : idClave === "next" ? claves.siguiente : null;
  if (!secreto) return "firma_mala";
  const esperada = Buffer.from(firmaEsperada(secreto, marca, cuerpo));
  const dada = Buffer.from(recibida);
  return dada.length === esperada.length && timingSafeEqual(dada, esperada) ? "ok" : "firma_mala";
}
