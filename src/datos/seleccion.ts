/**
 * Elige QUIÉN responde a las pantallas: la fuente de ejemplo («mock») o la API real («http»).
 *
 * Se decide al COMPILAR con NEXT_PUBLIC_FUENTE_DATOS=http|mock (por defecto, mock). Como el valor se
 * sustituye en la compilación, en un build «http» la rama del mock queda como código muerto y, al no
 * usarse nada del módulo `mock`, NO entra en el paquete del navegador (la fuente de ejemplo acepta
 * cualquier contraseña: no puede llegar a producción). `scripts/comprobar-sin-mock.mjs` lo verifica
 * sobre el resultado de `next build`.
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
