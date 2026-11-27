/**
 * Contacto con soporte de EJEMPLO (mock). Reglas: asunto, mensaje y un correo válido (hace falta
 * para poder responder); acuse con referencia; anti-spam con un campo trampa (el robot recibe un
 * acuse normal pero su mensaje se descarta) y un límite de envíos seguidos.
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

/** La fuente de ejemplo, con una ayuda extra para las pruebas: las referencias realmente recibidas. */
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
      // Campo trampa lleno = robot: acuse normal, pero no se guarda nada.
      if (s.web.trim() === "") recibidos.push(acuse.referencia);
      return acuse;
    },
    recibidos: () => [...recibidos],
  };
}
