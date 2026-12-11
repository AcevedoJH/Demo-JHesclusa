/**
 * Límite de intentos de acceso (doc 06 T3, doc 20 §3.2): frena la fuerza bruta y el «credential stuffing».
 *
 *  - POR CUENTA (correo): bloqueo PROGRESIVO. Cada 5 fallos seguidos se bloquea más tiempo
 *    (1 min, 5 min, 15 min, 1 h…). Un acceso correcto lo pone a cero.
 *  - POR ORIGEN (IP): como mucho 20 fallos en 15 minutos desde la misma dirección.
 *
 * Está en MEMORIA del proceso: vale para una sola instancia del servidor (la arquitectura actual).
 * Si algún día hay varias instancias o hace falta que sobreviva a un reinicio, se cambia por una tabla
 * de PostgreSQL sin tocar a quien lo usa (la interfaz es la misma).
 */

const VENTANA_IP_MS = 15 * 60 * 1000;
const MAX_FALLOS_IP = 20;
const FALLOS_POR_TRAMO = 5;
/** Segundos de bloqueo según el tramo (5 fallos = tramo 1, 10 = tramo 2…). El último se repite. */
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

  /** Si hay bloqueo vigente, devuelve los segundos que faltan; si no, `null`. */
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

  /** Anota un fallo. Devuelve los segundos del bloqueo si ESTE fallo acaba de iniciar uno de la cuenta; si no, `null`. */
  /** Fallos seguidos de la cuenta (0 si no hay). */
  fallos(cuenta: string): number {
    return this.cuentas.get(cuenta.toLowerCase())?.fallos ?? 0;
  }

  /** Segundos que faltan del bloqueo de ESA CUENTA (no el de la IP), o `null` si no está bloqueada. */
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

  /** Un acceso correcto olvida los fallos de esa cuenta (no los de la IP). */
  registrarExito(cuenta: string): void {
    this.cuentas.delete(cuenta.toLowerCase());
  }

  private fallosRecientes(ip: string, t: number): number[] {
    return (this.ips.get(ip) ?? []).filter((x) => x > t - VENTANA_IP_MS);
  }

  /** Evita que la memoria crezca sin límite si alguien prueba millones de correos distintos. */
  private limpiar(t: number): void {
    if (this.cuentas.size > MAX_ENTRADAS) {
      for (const [k, v] of this.cuentas) if (v.bloqueadoHasta < t) this.cuentas.delete(k);
    }
    if (this.ips.size > MAX_ENTRADAS) {
      for (const [k, v] of this.ips) if (!v.some((x) => x > t - VENTANA_IP_MS)) this.ips.delete(k);
    }
  }
}
