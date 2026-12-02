/**
 * Límite de llamadas del PANEL al servidor MCP, POR PERSONA (doc 06, T8): los botones que hacen hablar al panel
 * con el servidor MCP («Comprobar», «Explorar», conectar, añadir servidor, rotar credenciales) no pueden repetirse
 * sin freno, ni a mano ni con un script o un bucle. Ventana fija de un minuto, en memoria (un solo proceso).
 *
 * Es ADEMÁS de las defensas que ya hay (sesión + CSRF + 2FA + Cloudflare Access) y de la espera de 5 s por
 * servidor de «Comprobar». Para el gateway del agente hay otro límite, por token (`gateway/limite.ts`).
 */
import { LimitadorGateway } from "../gateway/limite";
import { demasiadasPeticiones } from "./errores";
import type { Servidor } from "./contexto";

/** Llamadas al servidor MCP por minuto y persona. Un uso normal queda muy por debajo. */
export const MAX_LLAMADAS_AL_SERVIDOR_POR_MINUTO = 30;

const limitadores = new WeakMap<Servidor, LimitadorGateway>();

/** Cuenta una llamada de la persona al servidor MCP; si se pasa del tope, `429 rate_limited` con `Retry-After`. */
export function limitarLlamadasAlServidor(srv: Servidor, idUsuario: string): void {
  let l = limitadores.get(srv);
  if (!l) {
    l = new LimitadorGateway(MAX_LLAMADAS_AL_SERVIDOR_POR_MINUTO);
    limitadores.set(srv, l);
  }
  const r = l.intentar(idUsuario);
  if (!r.permitido) throw demasiadasPeticiones(r.reintentarEnS);
}
