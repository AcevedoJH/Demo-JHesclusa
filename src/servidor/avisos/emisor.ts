/**
 * Tiempo real del buzón de avisos (BE-9 v2, ADR-032).
 *
 * El navegador ya tiene abierta UNA conexión de tiempo real (`GET /events`, SSE) para la bandeja. Los avisos
 * viajan por ELLA (así una pestaña no abre una conexión más). Este «emisor» es el repartidor: guarda quién está
 * escuchando y le entrega solo SUS avisos.
 *
 * Tres eventos, todos con un JSON pequeño y sin datos internos:
 *   - `notice.created`  {notice}      apareció un aviso nuevo.
 *   - `notice.updated`  {notice}      cambió su gravedad o sus datos (p. ej. quedan menos días).
 *   - `notice.resolved` {id, key}     la condición dejó de cumplirse: el aviso desaparece.
 *
 * Y una tarea periódica (`sincronizarSuscritos`) revisa las condiciones de quien está conectado, de modo que el
 * aviso aparece o se resuelve solo, sin que la persona tenga que recargar.
 */
import { registrarError } from "../registro";
import { aRegistroAviso, leerCondiciones, sincronizar, type CambiosAvisos } from "./servicio";
import type { Servidor } from "../http/contexto";

export interface EventoAviso {
  nombre: "notice.created" | "notice.updated" | "notice.resolved";
  /** JSON ya serializado. */
  datos: string;
}

export class EmisorAvisos {
  private oyentes = new Map<string, Set<(e: EventoAviso) => void>>();

  /** Empieza a entregar a `oyente` los avisos de la persona. Devuelve la función que deja de hacerlo. */
  suscribir(idPersona: string, oyente: (e: EventoAviso) => void): () => void {
    const conjunto = this.oyentes.get(idPersona) ?? new Set();
    conjunto.add(oyente);
    this.oyentes.set(idPersona, conjunto);
    return () => {
      conjunto.delete(oyente);
      if (conjunto.size === 0) this.oyentes.delete(idPersona);
    };
  }

  /** Personas que tienen ahora mismo el tiempo real abierto (a las demás no hace falta revisarlas). */
  personasSuscritas(): string[] {
    return [...this.oyentes.keys()];
  }

  /** Entrega los cambios de una sincronización a las pestañas de la persona. */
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
 * Tarea periódica: pone al día los avisos de quien tiene el tiempo real abierto y emite lo que cambió. Un fallo con
 * una persona no impide revisar a las demás (y no se registra nada que pueda llevar datos).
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
