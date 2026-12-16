/**
 * Cuenta atrás de los bloqueos por «demasiados intentos» (pedido del titular, 2026-12-11): la persona ve cuánto falta
 * para poder volver a probar, en vez de adivinar. Aquí solo el formato y el cálculo (funciones puras, fáciles de probar).
 */

/** «4:59», «0:07» o, si pasa de una hora, «1:00:00». Siempre hacia ARRIBA: nunca dice 0 si aún falta algo. */
export function formatoCuentaAtras(segundos: number): string {
  const s = Math.max(0, Math.ceil(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const dos = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${dos(m)}:${dos(r)}` : `${m}:${dos(r)}`;
}

/** Frase para lectores de pantalla (no cambia cada segundo): «5 minutos», «1 hora»… redondeada hacia arriba. */
export function textoEspera(segundos: number, idioma: "es" | "en"): string {
  const s = Math.max(1, Math.ceil(segundos));
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
  if (s < 60)
    return idioma === "es" ? plural(s, "segundo", "segundos") : plural(s, "second", "seconds");
  const min = Math.ceil(s / 60);
  if (min < 60)
    return idioma === "es" ? plural(min, "minuto", "minutos") : plural(min, "minute", "minutes");
  const h = Math.ceil(min / 60);
  return idioma === "es" ? plural(h, "hora", "horas") : plural(h, "hour", "hours");
}

/** Segundos que faltan hasta `hastaMs` (0 si ya pasó o no hay). */
export function segundosRestantes(hastaMs: number | null, ahoraMs: number): number {
  return hastaMs === null ? 0 : Math.max(0, Math.ceil((hastaMs - ahoraMs) / 1000));
}

/* ---- Memoria en la pestaña: sobrevive a recargar la página, no a cerrar la pestaña ---- */

export interface BloqueoGuardado {
  /** Correo en minúsculas al que pertenece la cuenta atrás: otro correo no la ve. */
  correo: string;
  /** Instante (ms Unix) en que se puede volver a intentar. */
  hasta: number;
  /** Intentos fallidos que dijo el servidor, si los dijo. */
  intentos: number | null;
}

const CLAVE = "jah-bloqueo-login";
/** Nombre antiguo (prefijo «jh-»): se lee y se migra para no perder una cuenta atrás en curso. */
const CLAVE_ANTIGUA = "jh-bloqueo-login";
export const normalizarCorreo = (c: string) => c.trim().toLowerCase();

export function guardarBloqueo(b: BloqueoGuardado): void {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(b));
  } catch {
    // Sin almacenamiento (modo privado estricto): la cuenta atrás sigue en pantalla, solo no sobrevive a recargar.
  }
}

export function olvidarBloqueo(): void {
  try {
    sessionStorage.removeItem(CLAVE);
  } catch {
    /* nada */
  }
}

/** El bloqueo guardado, solo si sigue vigente y tiene la forma esperada (lo guardado en el navegador no es de fiar). */
export function leerBloqueo(ahoraMs: number): BloqueoGuardado | null {
  try {
    let bruto = sessionStorage.getItem(CLAVE);
    if (!bruto) {
      bruto = sessionStorage.getItem(CLAVE_ANTIGUA);
      if (bruto) {
        sessionStorage.setItem(CLAVE, bruto);
        sessionStorage.removeItem(CLAVE_ANTIGUA);
      }
    }
    if (!bruto) return null;
    const v = JSON.parse(bruto) as Partial<BloqueoGuardado>;
    if (
      typeof v.correo !== "string" ||
      typeof v.hasta !== "number" ||
      !Number.isFinite(v.hasta) ||
      v.hasta <= ahoraMs ||
      v.hasta > ahoraMs + 24 * 3600_000
    ) {
      olvidarBloqueo();
      return null;
    }
    return {
      correo: v.correo,
      hasta: v.hasta,
      intentos: typeof v.intentos === "number" ? v.intentos : null,
    };
  } catch {
    return null;
  }
}
