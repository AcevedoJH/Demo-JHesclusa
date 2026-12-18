/**
 * Gateway request limit PER TOKEN: a leaked token or a runaway agent cannot overload the panel or your
 * MCP server. Fixed one-minute window, in memory (the panel runs as a single process; if there were several, this counter would move to the database).
 */
export const MAX_PETICIONES_POR_MINUTO = 120;
/**
 * Cap on requests PER PERSON towards EXTERNAL servers, adding up all their tokens and servers: a runaway
 * agent cannot use JHesclusa as a launch pad against a third party, nor multiply the cap per token
 * by creating more tokens.
 */
export const MAX_PETICIONES_EXTERNOS_POR_PERSONA_Y_MINUTO = 60;
const VENTANA_MS = 60_000;

interface Ventana {
  inicio: number;
  cuenta: number;
}

export class LimitadorGateway {
  private ventanas = new Map<string, Ventana>();

  constructor(
    private readonly maximo = MAX_PETICIONES_POR_MINUTO,
    private readonly ahora: () => number = Date.now,
  ) {}

  /** Counts a request of the token. If it exceeds the maximum, returns the seconds left until another window opens. */
  intentar(
    idToken: string,
  ): { permitido: true } | { permitido: false; reintentarEnS: number; primeraVez: boolean } {
    const t = this.ahora();
    const v = this.ventanas.get(idToken);
    if (!v || t - v.inicio >= VENTANA_MS) {
      this.ventanas.set(idToken, { inicio: t, cuenta: 1 });
      this.limpiar(t);
      return { permitido: true };
    }
    v.cuenta += 1;
    if (v.cuenta > this.maximo) {
      return {
        permitido: false,
        reintentarEnS: Math.max(1, Math.ceil((v.inicio + VENTANA_MS - t) / 1000)),
        // Only the FIRST denial of the window is recorded in activity (otherwise abuse would fill the table).
        primeraVez: v.cuenta === this.maximo + 1,
      };
    }
    return { permitido: true };
  }

  /** Forgets the windows that already expired (so the map does not grow with tokens no longer used). */
  private limpiar(t: number): void {
    if (this.ventanas.size < 500) return;
    for (const [id, v] of this.ventanas) if (t - v.inicio >= VENTANA_MS) this.ventanas.delete(id);
  }
}
