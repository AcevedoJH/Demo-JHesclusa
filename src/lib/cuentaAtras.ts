/**
 * Countdown for the "too many attempts" blocks: the person sees how long remains
 * before they can try again, instead of guessing. Only the format and calculation here (pure functions, easy to test).
 */

/** "4:59", "0:07" or, beyond an hour, "1:00:00". Always rounded UP: it never says 0 while something remains. */
export function formatoCuentaAtras(segundos: number): string {
  const s = Math.max(0, Math.ceil(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const dos = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${dos(m)}:${dos(r)}` : `${m}:${dos(r)}`;
}

/** Sentence for screen readers (it does not change every second): "5 minutes", "1 hour"… rounded up. */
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

/** Seconds remaining until `hastaMs` (0 if already past or none). */
export function segundosRestantes(hastaMs: number | null, ahoraMs: number): number {
  return hastaMs === null ? 0 : Math.max(0, Math.ceil((hastaMs - ahoraMs) / 1000));
}

/* ---- Memory in the tab: it survives reloading the page, not closing the tab ---- */

export interface BloqueoGuardado {
  /** Lowercase email the countdown belongs to: another email does not see it. */
  correo: string;
  /** Instant (Unix ms) when trying again is allowed. */
  hasta: number;
  /** Failed attempts the server reported, if it did. */
  intentos: number | null;
}

const CLAVE = "jah-bloqueo-login";
/** Old name ("jh-" prefix): it is read and migrated so as not to lose a countdown in progress. */
const CLAVE_ANTIGUA = "jh-bloqueo-login";
export const normalizarCorreo = (c: string) => c.trim().toLowerCase();

export function guardarBloqueo(b: BloqueoGuardado): void {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(b));
  } catch {
    // No storage (strict private mode): the countdown continues on screen, it just does not survive a reload.
  }
}

export function olvidarBloqueo(): void {
  try {
    sessionStorage.removeItem(CLAVE);
  } catch {
    /* nothing */
  }
}

/** The stored block, only if still in force and with the expected shape (what is stored in the browser cannot be trusted). */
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
