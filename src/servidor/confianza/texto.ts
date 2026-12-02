/**
 * Huella y comprobación del texto de la declaración de confianza (BE-6 paso 6.3).
 * El navegador manda la versión y el idioma que mostró; el servidor NO se fía: recalcula la huella del texto
 * que él conoce y rechaza versiones desconocidas. Lo que se guarda es lo que el servidor sabe, no lo que diga el cliente.
 */
import { createHash } from "node:crypto";
import {
  VERSION_ACTUAL_DECLARACION,
  VERSION_TERMINOS,
  VERSIONES_DECLARACION,
  textoCanonico,
  textoDeclaracion,
} from "@/contenido/declaracionConfianza";
import type { Idioma } from "@/lib/preferencias";

export interface DeclaracionConocida {
  /** `<versión>/<idioma>`: lo que se guarda en `texto_version`. */
  textoVersion: string;
  textoSha256: string;
  terminosVersion: string;
}

export function huellaTexto(
  idioma: Idioma,
  version: string = VERSION_ACTUAL_DECLARACION,
): string | null {
  const t = textoDeclaracion(idioma, version);
  return t ? createHash("sha256").update(textoCanonico(t), "utf8").digest("hex") : null;
}

/** Todas las versiones publicadas con su huella (para mostrar el texto exacto que aceptó cada persona). */
export function huellasPublicadas(): Array<{ version: string; idioma: Idioma; sha256: string }> {
  return VERSIONES_DECLARACION.flatMap((v) =>
    (["es", "en"] as const).map((idioma) => ({
      version: v.version,
      idioma,
      sha256: huellaTexto(idioma, v.version) as string,
    })),
  );
}

export type ResultadoComprobacion =
  | { ok: true; declaracion: DeclaracionConocida }
  | { ok: false; code: "declaration_unknown" | "declaration_outdated" | "declaration_mismatch" };

/**
 * Comprueba lo que declara el cliente. Solo se acepta firmar la versión VIGENTE (si hay una nueva, la persona
 * debe leerla) y con la huella exacta.
 */
export function comprobarDeclaracion(
  version: string,
  idioma: string,
  sha256: string,
): ResultadoComprobacion {
  if (idioma !== "es" && idioma !== "en") return { ok: false, code: "declaration_unknown" };
  const huella = huellaTexto(idioma, version);
  if (huella === null) return { ok: false, code: "declaration_unknown" };
  if (version !== VERSION_ACTUAL_DECLARACION) return { ok: false, code: "declaration_outdated" };
  if (sha256 !== huella) return { ok: false, code: "declaration_mismatch" };
  return {
    ok: true,
    declaracion: {
      textoVersion: `${version}/${idioma}`,
      textoSha256: huella,
      terminosVersion: VERSION_TERMINOS,
    },
  };
}
