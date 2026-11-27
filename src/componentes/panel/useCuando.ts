"use client";

/**
 * Devuelve una función que escribe «cuándo» ocurrió algo de forma cercana:
 * «ahora», «hoy 10:42», «ayer 20:03» o «hace 3 días» (según el idioma y la hora de Madrid).
 */
import { useCallback, useState } from "react";
import { useTexto } from "@/i18n/proveedor";
import { diasDesde, horaEnZona } from "@/lib/zonaHoraria";

export function useCuando(): (iso: string) => string {
  const t = useTexto();
  // «Ahora» se fija al abrir la pantalla: así los textos no cambian solos en cada pintado.
  const [ahora] = useState(() => new Date());
  return useCallback(
    (iso: string) => {
      if (Math.abs(Date.parse(iso) - ahora.getTime()) < 60_000) return t("when_now");
      const dias = diasDesde(iso, ahora);
      if (dias <= 0) return t("when_today", { t: horaEnZona(iso) });
      if (dias === 1) return t("when_yesterday", { t: horaEnZona(iso) });
      return t("when_days", { n: dias });
    },
    [ahora, t],
  );
}
