"use client";

/**
 * Returns a function that writes "when" something happened in a friendly way:
 * "now", "today 10:42", "yesterday 20:03" or "3 days ago" (depending on language and Madrid time).
 */
import { useCallback, useState } from "react";
import { useTexto } from "@/i18n/proveedor";
import { diasDesde, horaEnZona } from "@/lib/zonaHoraria";

export function useCuando(): (iso: string) => string {
  const t = useTexto();
  // "Now" is fixed when the screen opens: so the texts do not change by themselves with each paint.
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
