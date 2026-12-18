/**
 * Limit on sign-in attempts: stops brute force and credential stuffing.
 *
 *  - PER ACCOUNT (email): PROGRESSIVE lock. Every 5 failures in a row the lock gets longer
 *    (1 min, 5 min, 15 min, 1 h…). A successful sign-in resets it.
 *  - PER ORIGIN (IP): at most 20 failures in 15 minutes from the same address.
 *
 * It lives in the process MEMORY: valid for a single server instance (the current architecture).
 * If there are ever several instances or it must survive a restart, it is swapped for a PostgreSQL
 * table without touching its callers (the interface is the same).
 */

const VENTANA_IP_MS = 15 * 60 * 1000;
const MAX_FALLOS_IP = 20;
const FALLOS_POR_TRAMO = 5;
/** Lock seconds per tier (5 failures = tier 1, 10 = tier 2…). The last one repeats. */
const BLOQUEOS_S = [60, 300, 900, 3600];
const MAX_ENTRADAS = 10_000;

interface EntradaCuenta {
  fallos: number;
  bloqueadoHasta: number;
}

export class Limitador {
  private cuentas = new Map<string, EntradaCuenta>();
  private ips = new Map<string, number[]>();

  constructor(private readonly ahora: () => number = Date.now) {}

  /** If a lock is in force, returns the seconds left; otherwise `null`. */
  bloqueo(ip: string, cuenta: string): number | null {
    const t = this.ahora();
    const c = this.cuentas.get(cuenta.toLowerCase());
    if (c && c.bloqueadoHasta > t) return Math.ceil((c.bloqueadoHasta - t) / 1000);
    const intentosIp = this.fallosRecientes(ip, t);
    if (intentosIp.length >= MAX_FALLOS_IP) {
      return Math.ceil((intentosIp[0] + VENTANA_IP_MS - t) / 1000);
    }
    return null;
  }

  /** Records a failure. Returns the lock's seconds if THIS failure has just started one for the account; otherwise `null`. */
  /** Failures in a row for the account (0 if none). */
  fallos(cuenta: string): number {
    return this.cuentas.get(cuenta.toLowerCase())?.fallos ?? 0;
  }

  /** Seconds left of THAT ACCOUNT's lock (not the IP's), or `null` if it is not locked. */
  bloqueoCuenta(cuenta: string): number | null {
    const c = this.cuentas.get(cuenta.toLowerCase());
    const t = this.ahora();
    return c && c.bloqueadoHasta > t ? Math.ceil((c.bloqueadoHasta - t) / 1000) : null;
  }

  registrarFallo(ip: string, cuenta: string): number | null {
    const t = this.ahora();
    const clave = cuenta.toLowerCase();
    const c = this.cuentas.get(clave) ?? { fallos: 0, bloqueadoHasta: 0 };
    c.fallos += 1;
    let nuevoBloqueo: number | null = null;
    if (c.fallos % FALLOS_POR_TRAMO === 0) {
      const tramo = Math.min(c.fallos / FALLOS_POR_TRAMO, BLOQUEOS_S.length) - 1;
      c.bloqueadoHasta = t + BLOQUEOS_S[tramo] * 1000;
      nuevoBloqueo = BLOQUEOS_S[tramo];
    }
    this.cuentas.set(clave, c);
    const lista = this.fallosRecientes(ip, t);
    lista.push(t);
    this.ips.set(ip, lista);
    this.limpiar(t);
    return nuevoBloqueo;
  }

  /** A successful sign-in forgets that account's failures (not the IP's). */
  registrarExito(cuenta: string): void {
    this.cuentas.delete(cuenta.toLowerCase());
  }

  private fallosRecientes(ip: string, t: number): number[] {
    return (this.ips.get(ip) ?? []).filter((x) => x > t - VENTANA_IP_MS);
  }

  /** Prevents memory from growing without limit if someone tries millions of different emails. */
  private limpiar(t: number): void {
    if (this.cuentas.size > MAX_ENTRADAS) {
      for (const [k, v] of this.cuentas) if (v.bloqueadoHasta < t) this.cuentas.delete(k);
    }
    if (this.ips.size > MAX_ENTRADAS) {
      for (const [k, v] of this.ips) if (!v.some((x) => x > t - VENTANA_IP_MS)) this.ips.delete(k);
    }
  }
}
