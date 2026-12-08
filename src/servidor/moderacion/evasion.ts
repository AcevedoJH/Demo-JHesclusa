/**
 * Detection of attempts to EVADE a penalty.
 *
 * NOTE: the detection method is deliberately NOT published, for security reasons: knowing how it works would help
 * someone to get around it. This file only keeps the interface the rest of the code uses; in this public repository
 * both functions do nothing. What stays visible is the design rule: a match is only a SIGNAL for a person to review,
 * it never blocks or limits anything by itself, and it never breaks the flow that calls it.
 */
/* eslint-disable @typescript-eslint/no-unused-vars -- the parameters document the interface */
import type { Bd } from "../bd/tipos";

export const DIAS_DE_VIGILANCIA = 0;

export async function guardarHuellasDePenalizacion(
  _bd: Bd,
  _claveSello: Buffer,
  _cuenta: string,
  _medida: string,
  _ahora: Date,
): Promise<number> {
  return 0;
}

export async function comprobarEvasion(
  _bd: Bd,
  _claveSello: Buffer,
  _cuenta: string,
  _ip: string,
  _motivo: "register" | "login",
): Promise<number> {
  return 0;
}
