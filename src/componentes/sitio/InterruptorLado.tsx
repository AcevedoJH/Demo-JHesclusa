"use client";

/**
 * "Left ◯━ Right" switch for the controls' side (logic in `lib/ladoControles.ts`).
 * It appears at the end of the mobile menu ("Menu side") and in the accessibility panel ("Button position"): both move
 * the same thing and stay in sync.
 *
 * Accessible: it is a `role="switch"` whose name says what "on" means ("… on the right"); the words
 * "Left" and "Right" of the sides are visual only (`aria-hidden`) and the active side's is highlighted (CSS).
 */
import { useSyncExternalStore } from "react";
import { usePreferencias } from "@/i18n/proveedor";
import { cambiarLado, ladoActual, suscribirLado, type Lado } from "@/lib/ladoControles";

/** Current side, up to date in all switches. On the server (and when hydrating) "right" is assumed. */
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
            e.currentTarget.focus(); // the menu or panel stay open and focus is not lost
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
