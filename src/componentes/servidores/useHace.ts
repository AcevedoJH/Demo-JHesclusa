"use client";

/**
 * Returns a function that writes "how long ago" something happened: "12 s ago", "3 min ago", "2 h ago"
 * or "4 days ago". "Now" is kept in state (the clock is not read on each paint) and is
 * updated by calling `refrescar()` when new data arrives.
 */
import { useCallback, useState } from "react";
import { useTexto } from "@/i18n/proveedor";

export function useHace(): { hace: (iso: string) => string; refrescar: () => void } {
  const t = useTexto();
  const [ahora, setAhora] = useState(() => Date.now());
  const hace = useCallback(
    (iso: string) => {
      // If the date is later than "now" (e.g. it was just checked), it counts as 0 s.
      const segundos = Math.max(0, Math.floor((ahora - Date.parse(iso)) / 1000));
      if (segundos < 60) return t("agoS", { n: segundos });
      if (segundos < 3600) return t("agoMin", { n: Math.floor(segundos / 60) });
      if (segundos < 86_400) return t("agoH", { n: Math.floor(segundos / 3600) });
      return t("when_days", { n: Math.floor(segundos / 86_400) });
    },
    [ahora, t],
  );
  const refrescar = useCallback(() => setAhora(Date.now()), []);
  return { hace, refrescar };
}
