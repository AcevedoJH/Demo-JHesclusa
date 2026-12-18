/**
 * Chooses WHO answers the screens: the sample source ("mock") or the real API ("http").
 *
 * It is decided at BUILD time with NEXT_PUBLIC_FUENTE_DATOS=http|mock (default, mock). As the value is
 * substituted at build time, in an "http" build the mock branch is dead code and, since nothing from the
 * `mock` module is used, it does NOT enter the browser bundle (the sample source accepts any
 * password: it must not reach production). `scripts/comprobar-sin-mock.mjs` verifies it
 * on the output of `next build`.
 */
import type { FuenteDatos } from "./fuente";
import { avisarErrorGlobal } from "./eventosGlobales";
import { crearFuenteDatosHttp } from "./http/fuenteHttp";
import { obtenerFuenteMock } from "./mock";
import { obtenerTokenRecaptcha, urlFormularios } from "@/lib/recaptcha";

export const FUENTE_HTTP = process.env.NEXT_PUBLIC_FUENTE_DATOS === "http";

export function crearFuenteDatos(): FuenteDatos {
  if (FUENTE_HTTP)
    return crearFuenteDatosHttp({
      alErrorGlobal: avisarErrorGlobal,
      obtenerTokenCaptcha: obtenerTokenRecaptcha,
      urlFormularios: urlFormularios(),
    });
  return obtenerFuenteMock();
}
