"use client";

/**
 * Devuelve una función que escribe «hace cuánto» ocurrió algo: «hace 12 s», «hace 3 min», «hace 2 h»
 * o «hace 4 días». «Ahora» se guarda en el estado (no se lee el reloj en cada pintado) y se
 * actualiza llamando a `refrescar()` cuando llegan datos nuevos.
 */
import { useCallback, useState } from "react";
import { useTexto } from "@/i18n/proveedor";

export function useHace(): { hace: (iso: string) => string; refrescar: () => void } {
  const t = useTexto();
  const [ahora, setAhora] = useState(() => Date.now());
  const hace = useCallback(
    (iso: string) => {
      // Si la fecha es posterior a «ahora» (p. ej. se acaba de comprobar), se cuenta como 0 s.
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
