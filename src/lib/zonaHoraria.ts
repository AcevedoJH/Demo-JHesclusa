/**
 * Dates and times in the panel's time zone (Europe/Madrid).
 *
 * The server stores dates as absolute instants (ISO 8601, UTC). The person sees and
 * edits them in THEIR local Madrid time (with the daylight-saving change). These functions convert from
 * one format to the other without depending on the computer's time zone. They are pure functions: they receive
 * "now" as a parameter so they can be tested with any date.
 */

/** Interface default time zone (the person can change it in Preferences). */
export const ZONA = "Europe/Madrid";

/** Time format chosen by the person: `auto` (according to the language), `24h` or `12h`. */
export type FormatoHora = "auto" | "24h" | "12h";

/*
 * ACTIVE zone and format: they are read from the person's preferences on entering and all the functions in
 * this file use them when no other zone is passed. It is module state with subscription (not a React
 * context) so as not to touch every screen: the page layout is repainted when they change (`version`).
 */
let zonaActiva = ZONA;
let formatoActivo: FormatoHora = "auto";
let version = 0;
const oyentes = new Set<() => void>();

/** Sets the active zone and format; notifies whoever listens if something changed. */
export function fijarPreferenciasHora(zona: string, formato: FormatoHora): void {
  if (zona === zonaActiva && formato === formatoActivo) return;
  zonaActiva = zona;
  formatoActivo = formato;
  version += 1;
  oyentes.forEach((f) => f());
}
export const zonaActual = (): string => zonaActiva;
export const formatoHoraActual = (): FormatoHora => formatoActivo;
export const versionHora = (): number => version;
export function suscribirHora(f: () => void): () => void {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}

/** Intl `hourCycle` for the active format (`undefined` = the language's own). */
function cicloHora(): "h12" | "h23" | undefined {
  return formatoActivo === "12h" ? "h12" : formatoActivo === "24h" ? "h23" : undefined;
}

/** Parts of a date as seen in a time zone. */
interface Partes {
  anio: number;
  mes: number;
  dia: number;
  hora: number;
  minuto: number;
}

/** Breaks an instant into year, month, day, hour and minute of the given zone. */
function partesEnZona(instante: number, zona: string): Partes {
  const formato = new Intl.DateTimeFormat("en-GB", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const valores: Record<string, number> = {};
  for (const parte of formato.formatToParts(new Date(instante))) {
    if (parte.type !== "literal") valores[parte.type] = Number(parte.value);
  }
  return {
    anio: valores.year ?? 0,
    mes: valores.month ?? 0,
    dia: valores.day ?? 0,
    hora: valores.hour ?? 0,
    minuto: valores.minute ?? 0,
  };
}

/** Pads with zeros on the left to 2 digits. */
const dos = (n: number): string => String(n).padStart(2, "0");

/** Converts an ISO instant to the <input type="datetime-local"> format (YYYY-MM-DDTHH:mm) in the zone. */
export function isoAInputLocal(iso: string, zona: string = zonaActual()): string {
  const instante = Date.parse(iso);
  if (Number.isNaN(instante)) return "";
  const p = partesEnZona(instante, zona);
  return `${p.anio}-${dos(p.mes)}-${dos(p.dia)}T${dos(p.hora)}:${dos(p.minuto)}`;
}

/**
 * Converts what the person types (YYYY-MM-DDTHH:mm, the zone's time) into an ISO instant (UTC).
 * Returns null if the text is not a valid date.
 *
 * How it works: the instant is "guessed" as if the time were UTC and corrected with the difference
 * (offset) the zone has at that moment. It is repeated twice to get it right also near a
 * clock change.
 */
export function inputLocalAIso(valor: string, zona: string = zonaActual()): string | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(valor);
  if (!partes) return null;
  const [, a, m, d, h, mi] = partes.map(Number) as [number, number, number, number, number, number];
  const comoUtc = Date.UTC(a, m - 1, d, h, mi);
  if (Number.isNaN(comoUtc)) return null;

  /** Difference (ms) between the time the zone shows and UTC at that instant. */
  const offsetEn = (instante: number): number => {
    const p = partesEnZona(instante, zona);
    return (
      Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto) - Math.floor(instante / 60_000) * 60_000
    );
  };

  let instante = comoUtc - offsetEn(comoUtc);
  instante = comoUtc - offsetEn(instante);
  // It is checked that the typed date really exists (e.g. 31 February does not).
  if (isoAInputLocal(new Date(instante).toISOString(), zona) !== valor) return null;
  return new Date(instante).toISOString();
}

/** Time (HH:mm) of an instant in the zone. */
export function horaEnZona(iso: string, zona: string = zonaActual()): string {
  const instante = Date.parse(iso);
  if (formatoActivo === "12h") {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hourCycle: "h12",
      timeZone: zona,
    }).format(new Date(instante));
  }
  const p = partesEnZona(instante, zona);
  return `${dos(p.hora)}:${dos(p.minuto)}`;
}

/** Calendar days (in the zone) between an instant and "now": 0 = today, 1 = yesterday, 2 = the day before yesterday… */
export function diasDesde(iso: string, ahora: Date, zona: string = zonaActual()): number {
  const a = partesEnZona(Date.parse(iso), zona);
  const b = partesEnZona(ahora.getTime(), zona);
  const diaA = Date.UTC(a.anio, a.mes - 1, a.dia);
  const diaB = Date.UTC(b.anio, b.mes - 1, b.dia);
  return Math.round((diaB - diaA) / 86_400_000);
}

/** Readable date and time ("1 Dec 2026, 18:30") in the given language and zone. */
export function formatearFechaHora(
  iso: string,
  idioma: "es" | "en",
  zona: string = zonaActual(),
): string {
  const instante = Date.parse(iso);
  if (Number.isNaN(instante)) return iso;
  return new Intl.DateTimeFormat(idioma === "es" ? "es-ES" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: cicloHora(),
    timeZone: zona,
  }).format(new Date(instante));
}

/** Short date with weekday ("Wed, 2 Dec, 09:30") for the list rows. */
export function fechaCorta(iso: string, idioma: "es" | "en", zona: string = zonaActual()): string {
  const instante = Date.parse(iso);
  if (Number.isNaN(instante)) return iso;
  return new Intl.DateTimeFormat(idioma === "es" ? "es-ES" : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: cicloHora(),
    timeZone: zona,
  }).format(new Date(instante));
}
