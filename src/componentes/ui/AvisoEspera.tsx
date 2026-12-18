"use client";

/**
 * "Too many attempts" notice with a COUNTDOWN.
 *   "There have been 5 failed attempts. You can try again in 4:59."
 * It updates every second until it reaches 0, and then it tells whoever uses it (`alTerminar`) so they lift the
 * block and re-enable the button. The changing number is hidden from screen readers (reading it every second would be
 * unbearable): they receive ONE fixed sentence with the rounded time.
 */
import { useEffect, useState } from "react";
import { Alerta } from "./Alerta";
import { usePreferencias } from "@/i18n/proveedor";
import type { ClaveTexto } from "@/i18n/es";
import { formatoCuentaAtras, segundosRestantes, textoEspera } from "@/lib/cuentaAtras";

export function AvisoEspera({
  hasta,
  clave,
  intentos,
  alTerminar,
}: {
  /** Instant (Unix ms) when the wait ends. */
  hasta: number;
  /** Text with `{tiempo}` and, if applicable, `{n}`. */
  clave: ClaveTexto;
  intentos?: number | null;
  alTerminar: () => void;
}) {
  const { idioma, t } = usePreferencias();
  const [restan, setRestan] = useState(() => segundosRestantes(hasta, Date.now()));

  useEffect(() => {
    const id = setInterval(() => {
      const r = segundosRestantes(hasta, Date.now());
      setRestan(r);
      if (r <= 0) {
        clearInterval(id);
        alTerminar();
      }
    }, 250);
    return () => clearInterval(id);
  }, [hasta, alTerminar]);

  const variables = (tiempo: string) => ({ tiempo, ...(intentos ? { n: intentos } : {}) });
  const [antes = "", despues = ""] = t(clave, variables("\u0000")).split("\u0000");
  return (
    <Alerta tipo="err" data-testid="aviso-espera">
      <span className="sr-only">{t(clave, variables(textoEspera(restan, idioma)))}</span>
      <span aria-hidden="true">
        {antes}
        <strong data-testid="cuenta-atras">{formatoCuentaAtras(restan)}</strong>
        {despues}
      </span>
    </Alerta>
  );
}
