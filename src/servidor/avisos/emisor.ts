/**
 * Real time of the notice inbox.
 *
 * The browser already has ONE real-time connection open (`GET /events`, SSE) for the inbox. The notices
 * travel through IT (so a tab does not open one more connection). This "emitter" is the dispatcher: it keeps who is
 * listening and delivers only THEIR notices.
 *
 * Three events, all with a small JSON and no internal data:
 *   - `notice.created`  {notice}      a new notice appeared.
 *   - `notice.updated`  {notice}      its severity or data changed (e.g. fewer days left).
 *   - `notice.resolved` {id, key}     the condition stopped holding: the notice disappears.
 *
 * And a periodic task (`sincronizarSuscritos`) checks the conditions of whoever is connected, so that the
 * notice appears or resolves by itself, without the person having to reload.
 */
import { registrarError } from "../registro";
import { aRegistroAviso, leerCondiciones, sincronizar, type CambiosAvisos } from "./servicio";
import type { Servidor } from "../http/contexto";

export interface EventoAviso {
  nombre: "notice.created" | "notice.updated" | "notice.resolved";
  /** Already-serialised JSON. */
  datos: string;
}

export class EmisorAvisos {
  private oyentes = new Map<string, Set<(e: EventoAviso) => void>>();

  /** Starts delivering to `oyente` the person's notices. Returns the function that stops doing so. */
  suscribir(idPersona: string, oyente: (e: EventoAviso) => void): () => void {
    const conjunto = this.oyentes.get(idPersona) ?? new Set();
    conjunto.add(oyente);
    this.oyentes.set(idPersona, conjunto);
    return () => {
      conjunto.delete(oyente);
      if (conjunto.size === 0) this.oyentes.delete(idPersona);
    };
  }

  /** People who have real time open right now (the others do not need checking). */
  personasSuscritas(): string[] {
    return [...this.oyentes.keys()];
  }

  /** Delivers the changes of a synchronisation to the person's tabs. */
  emitir(idPersona: string, c: CambiosAvisos): void {
    const destino = this.oyentes.get(idPersona);
    if (!destino) return;
    const eventos: EventoAviso[] = [
      ...c.creados.map((f) => ({
        nombre: "notice.created" as const,
        datos: JSON.stringify({ notice: aRegistroAviso(f) }),
      })),
      ...c.actualizados.map((f) => ({
        nombre: "notice.updated" as const,
        datos: JSON.stringify({ notice: aRegistroAviso(f) }),
      })),
      ...c.resueltos.map((f) => ({
        nombre: "notice.resolved" as const,
        datos: JSON.stringify({ id: f.id, key: f.clave }),
      })),
    ];
    for (const e of eventos) for (const oyente of [...destino]) oyente(e);
  }
}

/**
 * Periodic task: brings up to date the notices of whoever has real time open and emits what changed. A failure with
 * one person does not prevent checking the others (and nothing that could carry data is logged).
 */
export async function sincronizarSuscritos(srv: Servidor): Promise<number> {
  let revisadas = 0;
  for (const id of srv.avisos.personasSuscritas()) {
    try {
      const cambios = await sincronizar(srv.bd, id, await leerCondiciones(srv, id));
      srv.avisos.emitir(id, cambios);
      revisadas += 1;
    } catch {
      registrarError({ mensaje: "avisos_no_sincronizados" });
    }
  }
  return revisadas;
}
