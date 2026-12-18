/**
 * In-memory limiter of sends. Used by "forgot my password" (3 per hour per IP).
 *
 * The public contact and report forms NO longer go through the panel: they are received by the Forms
 * Worker, which verifies reCAPTCHA v3 and limits per IP. What remains here is only the IN-MEMORY sliding window
 * per IP: the IP is not stored in the database nor mixed with the sign-in limiter (which counts failures):
 * each attempt spends one.
 */
export class LimiteEnvios {
  private porIp = new Map<string, number[]>();
  constructor(
    private readonly max = 5,
    private readonly ventanaMs = 60 * 60_000,
    private readonly ahora: () => number = Date.now,
  ) {}

  /** Seconds left if that IP has used up its sends for the window; `null` if it may send. */
  espera(ip: string): number | null {
    const t = this.ahora();
    const recientes = (this.porIp.get(ip) ?? []).filter((x) => x > t - this.ventanaMs);
    if (recientes.length >= this.max) return Math.ceil((recientes[0]! + this.ventanaMs - t) / 1000);
    return null;
  }

  /** Records an accepted send (also those the honeypot field discards: a robot must not be able to probe for free). */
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
