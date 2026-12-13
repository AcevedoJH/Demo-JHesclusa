/**
 * Verificación de la firma del Worker de formularios (doc 43 §7). El Worker firma con HMAC-SHA256 la cadena
 * «marca \n POST \n ruta \n SHA-256(cuerpo)» (la MISMA que construye `Worker-formularios-jhesclusa/src/panel.ts`; hay un
 * vector de prueba fijo en los dos lados). Cabeceras: `X-Jh-Timestamp`, `X-Jh-Signature` (`v1=`+hex), `X-Jh-Key-Id`.
 *
 * Se rechaza (401, sin decir cuál de las cosas falló) si la marca difiere más de ±5 minutos de la hora del servidor,
 * si la clave pedida no existe o si la firma no coincide (comparación de tiempo constante).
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
