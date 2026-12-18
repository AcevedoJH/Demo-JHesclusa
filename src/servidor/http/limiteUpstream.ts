/**
 * Limit of PANEL calls to the MCP server, PER PERSON: the buttons that make the panel talk
 * to the MCP server ("Check", "Explore", connect, add server, rotate credentials) cannot be repeated
 * without brakes, neither by hand nor with a script or a loop. Fixed one-minute window, in memory (a single process).
 *
 * It comes ON TOP of the defences that already exist (session + CSRF + 2FA + Cloudflare Access) and of the 5 s wait per
 * server of "Check". The agent's gateway has another limit, per token (`gateway/limite.ts`).
 */
import { LimitadorGateway } from "../gateway/limite";
import { demasiadasPeticiones } from "./errores";
import type { Servidor } from "./contexto";

/** Calls to the MCP server per minute and person. Normal use stays far below. */
export const MAX_LLAMADAS_AL_SERVIDOR_POR_MINUTO = 30;

const limitadores = new WeakMap<Servidor, LimitadorGateway>();

/** Counts a call from the person to the MCP server; if the cap is exceeded, `429 rate_limited` with `Retry-After`. */
export function limitarLlamadasAlServidor(srv: Servidor, idUsuario: string): void {
  let l = limitadores.get(srv);
  if (!l) {
    l = new LimitadorGateway(MAX_LLAMADAS_AL_SERVIDOR_POR_MINUTO);
    limitadores.set(srv, l);
  }
  const r = l.intentar(idUsuario);
  if (!r.permitido) throw demasiadasPeticiones(r.reintentarEnS);
}
