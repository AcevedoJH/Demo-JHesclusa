"use client";

/**
 * Aviso de «demasiados intentos» con CUENTA ATRÁS (pedido del titular, 2026-12-11).
 *   «Ha habido 5 intentos fallidos. Puedes volver a intentarlo dentro de 4:59.»
 * Se actualiza cada segundo hasta llegar a 0, y entonces avisa a quien lo usa (`alTerminar`) para que quite el
 * bloqueo y reactive el botón. El número que cambia va oculto a los lectores de pantalla (leerlo cada segundo sería
 * insoportable): ellos reciben UNA frase fija con el tiempo redondeado.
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
  /** Instante (ms Unix) en que termina la espera. */
  hasta: number;
  /** Texto con `{tiempo}` y, si procede, `{n}`. */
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
