/**
 * SAMPLE third-party reports (mock). It reproduces the rules (DSA art. 16):
 *  - anybody can report, without signing in; name and email are mandatory except for child sexual abuse (DSA art. 16.2.c),
 *  - it must state what content it is, where it is and why it is unlawful, and declare good faith,
 *  - an acknowledgement of receipt with a reference is returned,
 *  - anti-spam: a honeypot field (robots fill it in) and a limit of consecutive sends.
 * A robot (honeypot filled) receives a "normal" acknowledgement but the report is discarded: it is not
 * told it was detected.
 */
import { ErrorFuente } from "../errores";
import type { FuenteDenuncias } from "../fuente";
import { correoValido } from "@/lib/validaciones";
import { LATENCIA_MS } from "./datosDemo";

/** Maximum consecutive reports from the same origin before asking to wait (anti-spam). */
export const MAX_DENUNCIAS_SEGUIDAS = 5;
export const MAX_TEXTO = 2000;
export const MAX_UBICACION = 500;

export interface OpcionesDenunciasMock {
  latenciaMs?: number;
  ahora?: () => Date;
}

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function referencia(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `DEN-${Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join("")}`;
}

/** The sample source, with an extra helper for tests: the references actually received. */
export type FuenteDenunciasMock = FuenteDenuncias & { recibidas(): string[] };

export function crearFuenteDenunciasMock(
  opciones: OpcionesDenunciasMock = {},
): FuenteDenunciasMock {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  let seguidas = 0;
  /** Reports actually received (those from robots do not count). */
  const recibidas: string[] = [];

  return {
    async enviar(s) {
      await esperar();
      const contenido = s.contenido.trim();
      const ubicacion = s.ubicacion.trim();
      const motivo = s.motivo.trim();
      const correo = s.correo.trim();
      const nombre = s.nombre.trim();
      // Name and email are mandatory (DSA art. 16.2.c) except in child-sexual-abuse notices.
      const sinIdentificar = !s.abusoInfantil && (nombre === "" || correo === "");
      if (
        sinIdentificar ||
        contenido === "" ||
        ubicacion === "" ||
        motivo === "" ||
        ubicacion.length > MAX_UBICACION ||
        contenido.length > MAX_TEXTO ||
        motivo.length > MAX_TEXTO ||
        !s.buenaFe ||
        (correo !== "" && !correoValido(correo))
      ) {
        throw new ErrorFuente("validacion");
      }
      if (seguidas >= MAX_DENUNCIAS_SEGUIDAS) throw new ErrorFuente("limite");
      seguidas += 1;
      const acuse = { referencia: referencia(), recibidaEn: reloj().toISOString() };
      // Honeypot filled = robot: normal acknowledgement, but nothing is stored.
      if (s.web.trim() === "") recibidas.push(acuse.referencia);
      return acuse;
    },
    recibidas: () => [...recibidas],
  };
}
