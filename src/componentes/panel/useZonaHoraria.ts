"use client";

/**
 * Devuelve un número que cambia cuando la persona cambia su zona horaria o su formato de hora (Preferencias → Fecha y
 * hora). Quien lo use se vuelve a pintar; el diseño lo emplea además como `key` para repintar toda la pantalla.
 */
import { useSyncExternalStore } from "react";
import { suscribirHora, versionHora } from "@/lib/zonaHoraria";

export function useVersionHora(): number {
  return useSyncExternalStore(suscribirHora, versionHora, versionHora);
}
