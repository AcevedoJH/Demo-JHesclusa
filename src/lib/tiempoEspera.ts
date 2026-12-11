/**
 * Texto de cuánto hay que esperar («5 minutos», «1 hora», «40 segundos») para los mensajes de «demasiados intentos».
 * Se redondea SIEMPRE hacia arriba: decir «1 minuto» cuando faltan 61 segundos haría que la persona lo intentara
 * pronto y volviera a toparse con el bloqueo.
 */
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
