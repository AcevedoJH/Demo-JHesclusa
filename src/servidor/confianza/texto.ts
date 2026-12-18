/**
 * Fingerprint and check of the trust declaration's text.
 * The browser sends the version and language it showed; the server does NOT trust it: it recomputes the fingerprint of the text
 * it knows and rejects unknown versions. What is stored is what the server knows, not what the client says.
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
  /** `<version>/<language>`: what is stored in `texto_version`. */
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

/** All the published versions with their fingerprint (to show the exact text each person accepted). */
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
 * Checks what the client declares. Only signing the CURRENT version is accepted (if there is a new one, the person
 * must read it) and with the exact fingerprint.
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
