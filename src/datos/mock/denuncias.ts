/**
 * Denuncias de terceros de EJEMPLO (mock). Reproduce las reglas del doc 11 §8 (DSA art. 16):
 *  - cualquiera puede avisar, sin iniciar sesión; nombre y correo son obligatorios salvo abuso sexual infantil (DSA art. 16.2.c),
 *  - hay que indicar qué contenido es, dónde está y por qué es ilícito, y declarar buena fe,
 *  - se devuelve un acuse de recibo con una referencia,
 *  - anti-spam: un campo trampa (los robots lo rellenan) y un límite de envíos seguidos.
 * Un robot (campo trampa lleno) recibe un acuse «normal» pero la denuncia se descarta: no se le
 * dice que fue detectado.
 */
import { ErrorFuente } from "../errores";
import type { FuenteDenuncias } from "../fuente";
import { correoValido } from "@/lib/validaciones";
import { LATENCIA_MS } from "./datosDemo";

/** Máximo de denuncias seguidas desde un mismo origen antes de pedir esperar (anti-spam). */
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

/** La fuente de ejemplo, con una ayuda extra para las pruebas: las referencias realmente recibidas. */
export type FuenteDenunciasMock = FuenteDenuncias & { recibidas(): string[] };

export function crearFuenteDenunciasMock(
  opciones: OpcionesDenunciasMock = {},
): FuenteDenunciasMock {
  const latencia = opciones.latenciaMs ?? LATENCIA_MS;
  const reloj = opciones.ahora ?? (() => new Date());
  const esperar = () => new Promise<void>((resolver) => setTimeout(resolver, latencia));
  let seguidas = 0;
  /** Denuncias realmente recibidas (las de robots no entran). */
  const recibidas: string[] = [];

  return {
    async enviar(s) {
      await esperar();
      const contenido = s.contenido.trim();
      const ubicacion = s.ubicacion.trim();
      const motivo = s.motivo.trim();
      const correo = s.correo.trim();
      const nombre = s.nombre.trim();
      // Nombre y correo son obligatorios (DSA art. 16.2.c) salvo en los avisos de abuso sexual infantil.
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
      // Campo trampa lleno = robot: acuse normal, pero no se guarda nada.
      if (s.web.trim() === "") recibidas.push(acuse.referencia);
      return acuse;
    },
    recibidas: () => [...recibidas],
  };
}
