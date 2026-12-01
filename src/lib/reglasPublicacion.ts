/**
 * Reglas de una publicación de Instagram (las mismas que aplica el servidor MCP; doc 05).
 * Se usan en el navegador para avisar rápido y en la fuente de datos de ejemplo para simular al
 * servidor. El servidor real repite SIEMPRE estas comprobaciones.
 */
import type { TipoMedio } from "@/datos/tipos";
import { contarMenciones, MAX_MENCIONES } from "./especificacionesInstagram";

export { MAX_MENCIONES };

export const MAX_CARACTERES = 2200;
export const MAX_HASHTAGS = 30;
export const MAX_ALT = 1000;
/** La fecha de publicación debe estar entre 2 minutos y 75 días en el futuro. */
export const MIN_MINUTOS = 2;
export const MAX_DIAS = 75;
/** Longitud máxima del motivo de un rechazo. */
export const MAX_MOTIVO = 500;

/** Cuenta los hashtags de un texto (palabras que empiezan por #). */
export function contarHashtags(texto: string): number {
  return (texto.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
}

/** Un problema de validación: el campo afectado y el motivo. */
export interface Problema {
  campo: "texto" | "textoAlt" | "publicarEn";
  mensaje: string;
}

/** Cambios que se pueden validar (todos opcionales). */
export interface CambiosAValidar {
  texto?: string;
  textoAlt?: string;
  /** Instante ISO (UTC) de la nueva fecha de publicación. */
  publicarEn?: string;
}

/**
 * Valida los cambios de una publicación según su tipo de medio. Devuelve la lista de problemas
 * (vacía si todo es correcto).
 */
export function validarCambios(
  tipo: TipoMedio,
  cambios: CambiosAValidar,
  ahora: Date = new Date(),
): Problema[] {
  const problemas: Problema[] = [];
  if (cambios.texto !== undefined) {
    if (cambios.texto.length > MAX_CARACTERES)
      problemas.push({ campo: "texto", mensaje: `Máximo ${MAX_CARACTERES} caracteres` });
    if (contarHashtags(cambios.texto) > MAX_HASHTAGS)
      problemas.push({ campo: "texto", mensaje: `Máximo ${MAX_HASHTAGS} hashtags` });
    if (contarMenciones(cambios.texto) > MAX_MENCIONES)
      problemas.push({ campo: "texto", mensaje: `Máximo ${MAX_MENCIONES} menciones (@)` });
    if (tipo === "STORIES" && cambios.texto !== "")
      problemas.push({ campo: "texto", mensaje: "Las STORIES no admiten texto" });
  }
  if (cambios.textoAlt !== undefined) {
    if (cambios.textoAlt.length > MAX_ALT)
      problemas.push({ campo: "textoAlt", mensaje: `Máximo ${MAX_ALT} caracteres` });
    if (tipo !== "IMAGE" && cambios.textoAlt !== "")
      problemas.push({ campo: "textoAlt", mensaje: "El texto alternativo solo aplica a imágenes" });
  }
  if (cambios.publicarEn !== undefined) {
    const cuando = Date.parse(cambios.publicarEn);
    if (Number.isNaN(cuando)) problemas.push({ campo: "publicarEn", mensaje: "Fecha no válida" });
    else if (cuando < ahora.getTime() + MIN_MINUTOS * 60_000)
      problemas.push({
        campo: "publicarEn",
        mensaje: `Debe ser al menos ${MIN_MINUTOS} minutos en el futuro`,
      });
    else if (cuando > ahora.getTime() + MAX_DIAS * 86_400_000)
      problemas.push({ campo: "publicarEn", mensaje: `No puede superar ${MAX_DIAS} días` });
  }
  return problemas;
}
