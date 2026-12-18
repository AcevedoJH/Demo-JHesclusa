"use client";

/**
 * Returns a number that changes when the person changes their time zone or time format (Preferences → Date and
 * time). Whoever uses it repaints; the layout also uses it as a `key` to repaint the whole screen.
 */
import { useSyncExternalStore } from "react";
import { suscribirHora, versionHora } from "@/lib/zonaHoraria";

export function useVersionHora(): number {
  return useSyncExternalStore(suscribirHora, versionHora, versionHora);
}
