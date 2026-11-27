/**
 * Fuente de datos de EJEMPLO (mock): simula al servidor en memoria, sin red ni base de datos.
 * Reproduce las reglas del doc 23 §2 para que la interfaz se pueda probar entera:
 * mensaje único para los fallos de invitación, bloqueo tras 5 intentos de código y
 * rechazo a menores de 18 años.
 */
import { esMayorDeEdad } from "@/lib/edad";
import { claveValida, correoValido, normalizarCodigo } from "@/lib/validaciones";
import type { FuenteAcceso, FuenteDatos } from "../fuente";
import type { ResultadoRegistro, SolicitudRegistro } from "../tipos";
import { INTENTOS_MAXIMOS, INVITACION_DEMO, LATENCIA_MS } from "./datosDemo";

/** Espera artificial para simular el tiempo de respuesta de un servidor. */
const esperar = (ms: number = LATENCIA_MS) =>
  new Promise<void>((resolver) => setTimeout(resolver, ms));

/**
 * Crea una fuente de acceso NUEVA con su propio estado (los intentos restantes).
 * Se crea de nuevo en cada prueba para que no se contaminen entre sí.
 */
export function crearFuenteAccesoMock(latenciaMs: number = LATENCIA_MS): FuenteAcceso {
  // Intentos fallidos acumulados por token de invitación.
  const intentosFallidos = new Map<string, number>();

  return {
    async consultarInvitacion(token) {
      await esperar(latenciaMs);
      return token === INVITACION_DEMO.token ? { correo: INVITACION_DEMO.correo } : null;
    },

    async registrar(solicitud: SolicitudRegistro): Promise<ResultadoRegistro> {
      await esperar(latenciaMs);

      // 1) Sin token no hay invitación: mismo mensaje neutro, sin gastar intentos.
      const token = solicitud.tokenInvitacion;
      if (!token || token !== INVITACION_DEMO.token) {
        return { ok: false, motivo: "invitacion", intentosRestantes: null };
      }

      // 2) Invitación ya bloqueada por demasiados intentos.
      const fallos = intentosFallidos.get(token) ?? 0;
      if (fallos >= INTENTOS_MAXIMOS) return { ok: false, motivo: "bloqueada" };

      // 3) Código y correo deben coincidir con la invitación (todo o nada).
      const codigoCorrecto = normalizarCodigo(solicitud.codigo) === INVITACION_DEMO.codigo;
      const correoCorrecto =
        solicitud.correo.trim().toLowerCase() === INVITACION_DEMO.correo.toLowerCase();
      if (!codigoCorrecto || !correoCorrecto) {
        const nuevos = fallos + 1;
        intentosFallidos.set(token, nuevos);
        if (nuevos >= INTENTOS_MAXIMOS) return { ok: false, motivo: "bloqueada" };
        return { ok: false, motivo: "invitacion", intentosRestantes: INTENTOS_MAXIMOS - nuevos };
      }

      // 4) El servidor repite SIEMPRE las comprobaciones del formulario.
      if (!esMayorDeEdad(solicitud.fechaNacimiento)) return { ok: false, motivo: "menor" };
      if (
        !correoValido(solicitud.correo) ||
        !claveValida(solicitud.clave) ||
        !solicitud.declaraMayorEdad ||
        !solicitud.aceptaTerminos
      ) {
        return { ok: false, motivo: "datos" };
      }
      return { ok: true };
    },

    async estadoCuentaSuspendida() {
      await esperar(latenciaMs);
      return { aviso: 1 };
    },

    async enviarDeclaracion() {
      await esperar(latenciaMs);
    },
  };
}

/** Fuente de datos de ejemplo que usa la aplicación por defecto. */
export const fuenteMock: FuenteDatos = { acceso: crearFuenteAccesoMock() };
