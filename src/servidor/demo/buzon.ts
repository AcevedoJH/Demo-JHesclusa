/**
 * Local mailbox of the demo: NOTHING is ever sent. Every message the server would have mailed (2FA codes,
 * invitations, password resets…) is kept in memory and shown at `/dev/correos`.
 * Implements the same `EnviadorCorreo` interface as the real sender, so the rest of the code does not notice.
 */
import type { EnviadorCorreo, MensajeCorreo } from "../correo/enviador";

export interface CorreoBuzon extends MensajeCorreo {
  id: number;
  recibidoEn: string;
}

const MAXIMO = 200;
// Kept on `globalThis`: Next may bundle each route separately, but the mailbox must be ONE per process.
const global = globalThis as { __jahBuzonDemo?: CorreoBuzon[]; __jahBuzonSeq?: number };

export function correosDelBuzon(): CorreoBuzon[] {
  return [...(global.__jahBuzonDemo ?? [])].reverse(); // newest first
}

export class EnviadorBuzonDemo implements EnviadorCorreo {
  async enviar(mensaje: MensajeCorreo): Promise<{ entregado: boolean }> {
    const lista = (global.__jahBuzonDemo ??= []);
    global.__jahBuzonSeq = (global.__jahBuzonSeq ?? 0) + 1;
    lista.push({ ...mensaje, id: global.__jahBuzonSeq, recibidoEn: new Date().toISOString() });
    if (lista.length > MAXIMO) lista.splice(0, lista.length - MAXIMO);
    return { entregado: true };
  }
}
