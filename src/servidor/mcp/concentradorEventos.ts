/**
 * Real-time event concentrator.
 *
 * The MCP only allows a few simultaneous SSE connections (`MAX_ADMIN_SSE_SESSIONS`, 10 by default), so
 * one is NOT opened per browser: the panel keeps ONE connection per server towards the MCP and
 * spreads ("fan-out") each event to the subscribed people. Rules:
 *  - Each person only receives the events of THEIR servers.
 *  - The connection to the MCP is opened when the first person arrives and closed when the last one leaves.
 *  - If it is cut, it reconnects with growing waits (1 s, 2 s, 4 s … up to 30 s).
 *  - Each event goes out with `server_id` and `server_name` (for the unified inbox).
 */
import { EsquemaJobMcp, type ClienteCola } from "./clienteCola";
import { AnalizadorSse } from "./sse";
import { z } from "zod";

export interface EventoParaCliente {
  /** `job.created`, `job.updated`, `job.status_changed` or `job.deleted`. */
  nombre: string;
  /** Already-serialised JSON: `{"job": {…}, "previous_status"?: "…"}`. */
  datos: string;
}

/**
 * Where to look. The classic MCP emits SSE events (`cliente`). The MULTIPURPOSE MCP has no event channel: the
 * panel asks for its proposals every few seconds (`sondear`) and generates the events itself on seeing
 * changes (new proposal, another state, another version). Only while someone is listening.
 */
export type DestinoEventos =
  | { cliente: ClienteCola; nombre: string }
  | { sondear: () => Promise<{ id: string; status: string; version: number }[]>; nombre: string };

/** How often the multipurpose MCP is asked for changes in its inbox. */
export const INTERVALO_SONDEO_MS = 10_000;

const NOMBRES = new Set(["job.created", "job.updated", "job.status_changed", "job.deleted"]);
const EsquemaEvento = z.object({ job: EsquemaJobMcp, previous_status: z.string().optional() });

interface Servidor {
  oyentes: Set<(e: EventoParaCliente) => void>;
  parar: AbortController;
  /** The loop that currently keeps the connection to the MCP (`null` = none: paused or finished). */
  bucleActual: symbol | null;
}

/** How many real-time connections each person can have open at once (tabs). */
const MAX_CONEXIONES_POR_PERSONA = 5;

export class ConcentradorEventos {
  private servidores = new Map<string, Servidor>();
  private porPersona = new Map<string, number>();

  /**
   * Reserves one of the person's real-time connections. Returns the function that releases it, or
   * `null` if they already have the maximum (prevents an account or a script from using up the server's connections).
   */
  reservar(idPersona: string): (() => void) | null {
    const actuales = this.porPersona.get(idPersona) ?? 0;
    if (actuales >= MAX_CONEXIONES_POR_PERSONA) return null;
    this.porPersona.set(idPersona, actuales + 1);
    let liberada = false;
    return () => {
      if (liberada) return;
      liberada = true;
      const n = (this.porPersona.get(idPersona) ?? 1) - 1;
      if (n <= 0) this.porPersona.delete(idPersona);
      else this.porPersona.set(idPersona, n);
    };
  }

  constructor(
    /** Returns the client and the server's name, or `null` if it no longer exists. */
    private readonly resolver: (idServidor: string) => Promise<DestinoEventos | null>,
    private readonly espera: (ms: number) => Promise<void> = (ms) =>
      new Promise((r) => setTimeout(r, ms)),
    /** Between queries to the multipurpose MCP (tests shorten it). */
    private readonly intervaloSondeo: number = INTERVALO_SONDEO_MS,
  ) {}

  /** Subscribes to a server's events. Returns the function that cancels the subscription. */
  suscribir(idServidor: string, oyente: (e: EventoParaCliente) => void): () => void {
    let s = this.servidores.get(idServidor);
    if (!s) {
      s = { oyentes: new Set(), parar: new AbortController(), bucleActual: null };
      this.servidores.set(idServidor, s);
      void this.bucle(idServidor, s);
    }
    s.oyentes.add(oyente);
    return () => {
      const actual = this.servidores.get(idServidor);
      if (!actual) return;
      actual.oyentes.delete(oyente);
      if (actual.oyentes.size === 0) {
        // The last person left: the connection to the MCP is closed.
        actual.parar.abort();
        this.servidores.delete(idServidor);
      }
    };
  }

  /**
   * The server was DISCONNECTED: the connection to its MCP is cut, but the listener is NOT unsubscribed
   * (on reconnecting, `reanudar` opens it again without the tabs having to do anything).
   */
  pausar(idServidor: string): void {
    const s = this.servidores.get(idServidor);
    if (!s) return;
    s.bucleActual = null;
    s.parar.abort();
    s.parar = new AbortController();
  }

  /** The server was CONNECTED again: if people are listening and there is no connection to its MCP, one is opened. */
  reanudar(idServidor: string): void {
    const s = this.servidores.get(idServidor);
    if (!s || s.bucleActual !== null) return;
    void this.bucle(idServidor, s);
  }

  /** How many servers have an open connection (for tests and diagnostics). */
  conexionesAbiertas(): number {
    return this.servidores.size;
  }

  /** Keeps the connection to the MCP and repairs it if it is cut, until nobody is left subscribed. */
  private async bucle(idServidor: string, s: Servidor): Promise<void> {
    const mio = Symbol("bucle");
    s.bucleActual = mio;
    // The signal is fixed at the start: if it is later paused (and another is created), this loop ends and does not "inherit" the new one.
    const senal = s.parar.signal;
    try {
      await this.mantener(idServidor, s, senal);
    } finally {
      if (s.bucleActual === mio) s.bucleActual = null;
    }
  }

  private async mantener(idServidor: string, s: Servidor, senal: AbortSignal): Promise<void> {
    let intentos = 0;
    while (!senal.aborted) {
      try {
        const destino = await this.resolver(idServidor);
        if (!destino) return; // the server no longer exists or is disconnected
        if ("sondear" in destino) {
          // Without SSE: each response is compared with the previous one. If the query fails, it waits and retries.
          await this.sondearBucle(idServidor, destino, s, senal);
          return;
        }
        const r = await destino.cliente.abrirEventos(senal);
        if (!r.body) throw new Error("sin cuerpo");
        intentos = 0;
        const analizador = new AnalizadorSse();
        const decodificador = new TextDecoder();
        const lector = r.body.getReader();
        for (;;) {
          const { value, done } = await lector.read();
          if (done) break;
          for (const ev of analizador.empujar(decodificador.decode(value, { stream: true }))) {
            this.repartir(idServidor, destino.nombre, ev.nombre, ev.datos, s);
          }
        }
      } catch {
        /* connection cut or rejected: retried below */
      }
      if (senal.aborted) return;
      intentos += 1;
      await this.espera(Math.min(30_000, 1000 * 2 ** Math.min(intentos - 1, 5)));
    }
  }

  private async sondearBucle(
    idServidor: string,
    destino: Extract<DestinoEventos, { sondear: unknown }>,
    s: Servidor,
    senal: AbortSignal,
  ): Promise<void> {
    // The first read only sets the starting point: what was already there is not "new".
    let previos: Map<string, { status: string; version: number }> | null = null;
    while (!senal.aborted) {
      try {
        const trabajos = await destino.sondear();
        if (previos !== null) {
          for (const j of trabajos) {
            const antes = previos.get(j.id);
            const nombre = !antes
              ? "job.created"
              : antes.status !== j.status
                ? "job.status_changed"
                : antes.version !== j.version
                  ? "job.updated"
                  : null;
            if (nombre === null) continue;
            this.emitir(
              idServidor,
              destino.nombre,
              nombre,
              {
                job: j,
                ...(antes && antes.status !== j.status ? { previous_status: antes.status } : {}),
              },
              s,
            );
          }
        }
        previos = new Map(trabajos.map((j) => [j.id, { status: j.status, version: j.version }]));
      } catch {
        /* the MCP did not answer: it is tried again on the next turn */
      }
      if (senal.aborted) return;
      await this.espera(this.intervaloSondeo);
    }
  }

  private emitir(
    idServidor: string,
    nombreServidor: string,
    nombre: string,
    contenido: { job: object; previous_status?: string },
    s: Servidor,
  ): void {
    const salida: EventoParaCliente = {
      nombre,
      datos: JSON.stringify({
        ...contenido,
        job: { ...contenido.job, server_id: idServidor, server_name: nombreServidor },
      }),
    };
    for (const oyente of s.oyentes) {
      try {
        oyente(salida);
      } catch {
        /* a broken listener does not affect the others */
      }
    }
  }

  private repartir(
    idServidor: string,
    nombreServidor: string,
    nombre: string,
    datos: string,
    s: Servidor,
  ): void {
    if (!NOMBRES.has(nombre)) return;
    let evento: z.infer<typeof EsquemaEvento>;
    try {
      evento = EsquemaEvento.parse(JSON.parse(datos));
    } catch {
      return; // an event that does not comply with the contract is ignored (nothing is forwarded without validating)
    }
    const salida: EventoParaCliente = {
      nombre,
      datos: JSON.stringify({
        job: { ...evento.job, server_id: idServidor, server_name: nombreServidor },
        ...(evento.previous_status ? { previous_status: evento.previous_status } : {}),
      }),
    };
    for (const oyente of s.oyentes) {
      try {
        oyente(salida);
      } catch {
        /* a broken listener does not affect the others */
      }
    }
  }
}
