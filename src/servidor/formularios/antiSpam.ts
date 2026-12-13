/**
 * Limitador de envíos en memoria. Lo usa «olvidé mi contraseña» (3 por hora y por IP).
 *
 * Los formularios públicos de contacto y denuncias ya NO pasan por el panel (2026-12-13, ADR-049): los recibe el Worker
 * de formularios (doc 43), que verifica reCAPTCHA v3 y limita por IP. Aquí solo queda la ventana deslizante EN MEMORIA
 * por IP: no se guarda la IP en la base de datos ni se mezcla con el limitador del acceso (que cuenta fallos):
 * cada intento gasta uno.
 */
export class LimiteEnvios {
  private porIp = new Map<string, number[]>();
  constructor(
    private readonly max = 5,
    private readonly ventanaMs = 60 * 60_000,
    private readonly ahora: () => number = Date.now,
  ) {}

  /** Segundos que faltan si esa IP ya agotó sus envíos de la ventana; `null` si puede enviar. */
  espera(ip: string): number | null {
    const t = this.ahora();
    const recientes = (this.porIp.get(ip) ?? []).filter((x) => x > t - this.ventanaMs);
    if (recientes.length >= this.max) return Math.ceil((recientes[0]! + this.ventanaMs - t) / 1000);
    return null;
  }

  /** Anota un envío aceptado (también los que el campo trampa descarta: un robot no debe poder sondear gratis). */
  anotar(ip: string): void {
    const t = this.ahora();
    const recientes = (this.porIp.get(ip) ?? []).filter((x) => x > t - this.ventanaMs);
    recientes.push(t);
    this.porIp.set(ip, recientes);
    if (this.porIp.size > 5000) {
      for (const [k, v] of this.porIp)
        if (v.every((x) => x <= t - this.ventanaMs)) this.porIp.delete(k);
    }
  }
}
