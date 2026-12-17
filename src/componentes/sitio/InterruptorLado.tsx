"use client";

/**
 * Interruptor «Izquierda ◯━ Derecha» del lado de los controles (doc 35, 2026-12-17; lógica en `lib/ladoControles.ts`).
 * Sale al final del menú móvil («Lado del menú») y en el panel de accesibilidad («Posición del botón»): los dos mueven
 * lo mismo y se mantienen sincronizados.
 *
 * Accesible: es un `role="switch"` cuyo nombre dice qué significa «activado» («… a la derecha»); las palabras
 * «Izquierda» y «Derecha» de los lados son solo visuales (`aria-hidden`) y la del lado activo se resalta (CSS).
 */
import { useSyncExternalStore } from "react";
import { usePreferencias } from "@/i18n/proveedor";
import { cambiarLado, ladoActual, suscribirLado, type Lado } from "@/lib/ladoControles";

/** Lado actual, al día en todos los interruptores. En el servidor (y al hidratar) se asume «derecha». */
function useLado(): Lado {
  return useSyncExternalStore(suscribirLado, ladoActual, () => "derecha");
}

export function InterruptorLado({ titulo, nota }: { titulo: string; nota?: string }) {
  const { idioma } = usePreferencias();
  const es = idioma === "es";
  const lado = useLado();
  const derecha = lado === "derecha";
  return (
    <div className="sitio-lado">
      <span className="sitio-lado-titulo">{titulo}</span>
      <span className="sitio-lado-fila">
        <span className="sitio-lado-izq" aria-hidden="true">
          {es ? "Izquierda" : "Left"}
        </span>
        <button
          type="button"
          className="sitio-lado-sw"
          role="switch"
          aria-checked={derecha}
          aria-label={`${titulo}: ${es ? "a la derecha" : "on the right"}`}
          onClick={(e) => {
            cambiarLado(derecha ? "izquierda" : "derecha");
            e.currentTarget.focus(); // el menú o el panel siguen abiertos y el foco no se pierde
          }}
        />
        <span className="sitio-lado-der" aria-hidden="true">
          {es ? "Derecha" : "Right"}
        </span>
      </span>
      {nota && <span className="sitio-lado-nota">{nota}</span>}
    </div>
  );
}
