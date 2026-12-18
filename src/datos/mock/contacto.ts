/**
 * SAMPLE contact with support (mock). Rules: subject, message and a valid email (needed
 * to be able to reply); acknowledgement with a reference; anti-spam with a honeypot field (the robot gets a normal
 * acknowledgement but its message is discarded) and a limit of consecutive sends.
 */
import { ErrorFuente } from "../errores";
import type { FuenteContacto } from "../fuente";
import { correoValido } from "@/lib/validaciones";
import { LATENCIA_MS } from "./datosDemo";

export const MAX_MENSAJES_SEGUIDOS = 5;
export const MAX_ASUNTO = 120;
export const MAX_MENSAJE = 2000;

export interface OpcionesContactoMock {
  latenciaMs?: number;
  ahora?: () => Date;
}

/** The sample source, with an extra helper for tests: the references actually received. */
export type FuenteContactoMock = FuenteContacto & { recibidos(): string[] };

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function referencia(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `SOP-${Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join("")}`;
}

export function crearFuenteContactoMock(opciones: OpcionesContactoMock = {}): FuenteContactoMock {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  let seguidos = 0;
  const recibidos: string[] = [];

  return {
    async enviar(s) {
      await esperar();
      const asunto = s.asunto.trim();
      const mensaje = s.mensaje.trim();
      if (
        asunto === "" ||
        mensaje === "" ||
        asunto.length > MAX_ASUNTO ||
        mensaje.length > MAX_MENSAJE ||
        !correoValido(s.correo) ||
        !["doubt", "problem", "suggestion"].includes(s.tipo)
      ) {
        throw new ErrorFuente("validacion");
      }
      if (seguidos >= MAX_MENSAJES_SEGUIDOS) throw new ErrorFuente("limite");
      seguidos += 1;
      const acuse = { referencia: referencia(), recibidoEn: reloj().toISOString() };
      // Honeypot filled = robot: normal acknowledgement, but nothing is stored.
      if (s.web.trim() === "") recibidos.push(acuse.referencia);
      return acuse;
    },
    recibidos: () => [...recibidos],
  };
}
