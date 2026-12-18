/**
 * Date and time for system emails, in the panel's time zone (Madrid) and naming the zone, so that
 * nobody has to guess whether "15:30" is theirs or from somewhere else. Example: `2026-12-18 15:30 (Madrid time)`.
 */
const ZONA = "Europe/Madrid";

export function fechaHoraCorreo(d: Date, idioma: "es" | "en"): string {
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  const texto = `${v("year")}-${v("month")}-${v("day")} ${v("hour")}:${v("minute")}`;
  return idioma === "en" ? `${texto} (Madrid time)` : `${texto} (hora de Madrid)`;
}
