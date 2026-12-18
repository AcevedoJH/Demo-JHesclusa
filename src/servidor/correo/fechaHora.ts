/**
 * Fecha y hora para los correos del sistema, en la zona horaria del panel (Madrid) y con la zona dicha, para que
 * nadie tenga que adivinar si «15:30» es suya o de otro sitio. Ejemplo: `2026-12-18 15:30 (hora de Madrid)`.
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
