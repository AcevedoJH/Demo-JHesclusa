/**
 * Concentrador de eventos en tiempo real.
 *
 * El MCP solo admite unas pocas conexiones SSE a la vez (`MAX_ADMIN_SSE_SESSIONS`, 10 por defecto), así
 * que NO se abre una por cada navegador: el panel mantiene UNA conexión por servidor hacia el MCP y
 * reparte («fan-out») cada evento a las personas suscritas. Reglas:
 *  - Cada persona solo recibe los eventos de SUS servidores.
 *  - La conexión con el MCP se abre al llegar la primera persona y se cierra al irse la última.
 *  - Si se corta, se reconecta con espera creciente (1 s, 2 s, 4 s … hasta 30 s).
 *  - Cada evento sale con `server_id` y `server_name` (para la bandeja unificada, ADR-028).
 */
import { EsquemaJobMcp, type ClienteCola } from "./clienteCola";
import { AnalizadorSse } from "./sse";
import { z } from "zod";

export interface EventoParaCliente {
  /** `job.created`, `job.updated`, `job.status_changed` o `job.deleted`. */
  nombre: string;
  /** JSON ya serializado: `{"job": {…}, "previous_status"?: "…"}`. */
  datos: string;
}

/**
 * A dónde mirar. El MCP clásico emite eventos SSE (`cliente`). El MCP MULTIUSO no tiene canal de eventos: el
 * panel pregunta por sus propuestas cada pocos segundos (`sondear`) y genera él mismo los eventos al ver
 * cambios (propuesta nueva, otro estado, otra versión). Solo mientras haya alguien escuchando.
 */
export type DestinoEventos =
  | { cliente: ClienteCola; nombre: string }
  | { sondear: () => Promise<{ id: string; status: string; version: number }[]>; nombre: string };

/** Cada cuánto se pregunta al MCP multiuso por cambios en su bandeja. */
export const INTERVALO_SONDEO_MS = 10_000;

const NOMBRES = new Set(["job.created", "job.updated", "job.status_changed", "job.deleted"]);
const EsquemaEvento = z.object({ job: EsquemaJobMcp, previous_status: z.string().optional() });

interface Servidor {
  oyentes: Set<(e: EventoParaCliente) => void>;
  parar: AbortController;
  /** El bucle que mantiene hoy la conexión con el MCP (`null` = ninguno: pausado o terminado). */
  bucleActual: symbol | null;
}

/** Cuántas conexiones de tiempo real puede tener abiertas cada persona a la vez (pestañas). */
const MAX_CONEXIONES_POR_PERSONA = 5;

export class ConcentradorEventos {
  private servidores = new Map<string, Servidor>();
  private porPersona = new Map<string, number>();

  /**
   * Reserva una de las conexiones de tiempo real de la persona. Devuelve la función que la libera, o
   * `null` si ya tiene el máximo (evita que una cuenta o un script agote las conexiones del servidor).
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
    /** Devuelve el cliente y el nombre del servidor, o `null` si ya no existe. */
    private readonly resolver: (idServidor: string) => Promise<DestinoEventos | null>,
    private readonly espera: (ms: number) => Promise<void> = (ms) =>
      new Promise((r) => setTimeout(r, ms)),
    /** Entre consultas al MCP multiuso (las pruebas lo acortan). */
    private readonly intervaloSondeo: number = INTERVALO_SONDEO_MS,
  ) {}

  /** Se suscribe a los eventos de un servidor. Devuelve la función que cancela la suscripción. */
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
        // Se fue la última persona: se cierra la conexión con el MCP.
        actual.parar.abort();
        this.servidores.delete(idServidor);
      }
    };
  }

  /**
   * El servidor se DESCONECTÓ (ADR-031): se corta la conexión con su MCP, pero NO se da de baja a quien escucha
   * (al reconectarlo, `reanudar` vuelve a abrirla sin que las pestañas tengan que hacer nada).
   */
  pausar(idServidor: string): void {
    const s = this.servidores.get(idServidor);
    if (!s) return;
    s.bucleActual = null;
    s.parar.abort();
    s.parar = new AbortController();
  }

  /** El servidor se volvió a CONECTAR: si hay gente escuchando y no hay conexión con su MCP, se abre. */
  reanudar(idServidor: string): void {
    const s = this.servidores.get(idServidor);
    if (!s || s.bucleActual !== null) return;
    void this.bucle(idServidor, s);
  }

  /** Cuántos servidores tienen conexión abierta (para las pruebas y el diagnóstico). */
  conexionesAbiertas(): number {
    return this.servidores.size;
  }

  /** Mantiene la conexión con el MCP y la repara si se corta, hasta que no quede nadie suscrito. */
  private async bucle(idServidor: string, s: Servidor): Promise<void> {
    const mio = Symbol("bucle");
    s.bucleActual = mio;
    // La señal se fija al empezar: si luego se pausa (y se crea otra), este bucle termina y no «hereda» la nueva.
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
        if (!destino) return; // el servidor ya no existe o está desconectado
        if ("sondear" in destino) {
          // Sin SSE: se compara cada respuesta con la anterior. Si la consulta falla, se espera y se reintenta.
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
        /* conexión cortada o rechazada: se reintenta abajo */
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
    // La primera lectura solo fija el punto de partida: lo que ya había no es «nuevo».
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
        /* el MCP no contestó: se vuelve a intentar en el siguiente turno */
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
        /* un oyente roto no afecta a los demás */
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
      return; // un evento que no cumple el contrato se ignora (no se reenvía nada sin validar)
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
        /* un oyente roto no afecta a los demás */
      }
    }
  }
}
