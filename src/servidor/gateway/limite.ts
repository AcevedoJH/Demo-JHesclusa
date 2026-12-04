/**
 * Límite de peticiones del gateway POR TOKEN (BE-7, paso 7.5; T8 del doc 06): un token filtrado o un agente
 * descontrolado no puede saturar el panel ni tu servidor MCP. Ventana fija de un minuto, en memoria (el panel
 * corre en un solo proceso; si algún día hubiera varios, este contador pasaría a la base de datos).
 */
export const MAX_PETICIONES_POR_MINUTO = 120;
/**
 * Tope de peticiones POR PERSONA hacia servidores EXTERNOS (BE-6, 6.9), sumando todos sus tokens y servidores: un
 * agente descontrolado no puede usar a JHesclusa como lanzadera contra un tercero, ni multiplicar el tope por token
 * creando más tokens.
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

  /** Cuenta una petición del token. Si pasa del máximo, devuelve los segundos que faltan para que se abra otra ventana. */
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
        // Solo la PRIMERA denegación de la ventana se anota en la actividad (si no, un abuso llenaría la tabla).
        primeraVez: v.cuenta === this.maximo + 1,
      };
    }
    return { permitido: true };
  }

  /** Olvida las ventanas ya caducadas (para que el mapa no crezca con tokens que dejaron de usarse). */
  private limpiar(t: number): void {
    if (this.ventanas.size < 500) return;
    for (const [id, v] of this.ventanas) if (t - v.inicio >= VENTANA_MS) this.ventanas.delete(id);
  }
}
