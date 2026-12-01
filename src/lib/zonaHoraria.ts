/**
 * Fechas y horas en la zona horaria del panel (Europe/Madrid).
 *
 * El servidor guarda las fechas como instantes absolutos (ISO 8601, UTC). La persona las ve y las
 * edita en SU hora local de Madrid (con el cambio de hora de verano). Estas funciones convierten de
 * un formato al otro sin depender de la zona horaria del ordenador. Son funciones puras: reciben
 * «ahora» como parámetro para poder probarlas con cualquier fecha.
 */

/** Zona horaria de la interfaz (doc 25; mostrada en la cabecera). */
export const ZONA = "Europe/Madrid";

/** Partes de una fecha tal como se ven en una zona horaria. */
interface Partes {
  anio: number;
  mes: number;
  dia: number;
  hora: number;
  minuto: number;
}

/** Descompone un instante en año, mes, día, hora y minuto de la zona indicada. */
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

/** Rellena con ceros a la izquierda hasta 2 dígitos. */
const dos = (n: number): string => String(n).padStart(2, "0");

/** Convierte un instante ISO al formato de <input type="datetime-local"> (AAAA-MM-DDTHH:mm) en la zona. */
export function isoAInputLocal(iso: string, zona: string = ZONA): string {
  const instante = Date.parse(iso);
  if (Number.isNaN(instante)) return "";
  const p = partesEnZona(instante, zona);
  return `${p.anio}-${dos(p.mes)}-${dos(p.dia)}T${dos(p.hora)}:${dos(p.minuto)}`;
}

/**
 * Convierte lo que escribe la persona (AAAA-MM-DDTHH:mm, hora de la zona) en un instante ISO (UTC).
 * Devuelve null si el texto no es una fecha válida.
 *
 * Cómo funciona: se «adivina» el instante como si la hora fuese UTC y se corrige con la diferencia
 * (offset) que tiene la zona en ese momento. Se repite dos veces para acertar también cerca de un
 * cambio de hora.
 */
export function inputLocalAIso(valor: string, zona: string = ZONA): string | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(valor);
  if (!partes) return null;
  const [, a, m, d, h, mi] = partes.map(Number) as [number, number, number, number, number, number];
  const comoUtc = Date.UTC(a, m - 1, d, h, mi);
  if (Number.isNaN(comoUtc)) return null;

  /** Diferencia (ms) entre la hora que marca la zona y UTC en ese instante. */
  const offsetEn = (instante: number): number => {
    const p = partesEnZona(instante, zona);
    return (
      Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto) - Math.floor(instante / 60_000) * 60_000
    );
  };

  let instante = comoUtc - offsetEn(comoUtc);
  instante = comoUtc - offsetEn(instante);
  // Se comprueba que la fecha escrita existe de verdad (p. ej. 31 de febrero no).
  if (isoAInputLocal(new Date(instante).toISOString(), zona) !== valor) return null;
  return new Date(instante).toISOString();
}

/** Hora (HH:mm) de un instante en la zona. */
export function horaEnZona(iso: string, zona: string = ZONA): string {
  const p = partesEnZona(Date.parse(iso), zona);
  return `${dos(p.hora)}:${dos(p.minuto)}`;
}

/** Días de calendario (en la zona) entre un instante y «ahora»: 0 = hoy, 1 = ayer, 2 = anteayer… */
export function diasDesde(iso: string, ahora: Date, zona: string = ZONA): number {
  const a = partesEnZona(Date.parse(iso), zona);
  const b = partesEnZona(ahora.getTime(), zona);
  const diaA = Date.UTC(a.anio, a.mes - 1, a.dia);
  const diaB = Date.UTC(b.anio, b.mes - 1, b.dia);
  return Math.round((diaB - diaA) / 86_400_000);
}

/** Fecha y hora legibles («1 dic 2026, 18:30») en el idioma y la zona indicados. */
export function formatearFechaHora(iso: string, idioma: "es" | "en", zona: string = ZONA): string {
  const instante = Date.parse(iso);
  if (Number.isNaN(instante)) return iso;
  return new Intl.DateTimeFormat(idioma === "es" ? "es-ES" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: zona,
  }).format(new Date(instante));
}

/** Fecha corta con día de la semana («mié, 2 dic, 09:30») para las filas de la lista. */
export function fechaCorta(iso: string, idioma: "es" | "en", zona: string = ZONA): string {
  const instante = Date.parse(iso);
  if (Number.isNaN(instante)) return iso;
  return new Intl.DateTimeFormat(idioma === "es" ? "es-ES" : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: zona,
  }).format(new Date(instante));
}
