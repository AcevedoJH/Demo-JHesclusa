"use client";

/**
 * Guided first-steps tour: a floating card that explains each step and highlights the menu item it talks
 * about. "Got it" moves to the next one (and goes to that screen); "Skip" closes it. The person starts it (never on its own).
 * Accessible: it is a NON-modal dialog (no focus trap, nothing dimmed), announced calmly, focus goes to the
 * "Got it" button on each step and Escape closes it. The highlight is only visual (the card says the same in words).
 */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { useTexto } from "@/i18n/proveedor";
import {
  alCambiarRecorrido,
  fijarPasoRecorrido,
  PASOS_RECORRIDO,
  pasoActual,
} from "@/lib/recorrido";

interface Marco {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function RecorridoGuiado() {
  const t = useTexto();
  const router = useRouter();
  const paso = useSyncExternalStore(alCambiarRecorrido, pasoActual, () => null);
  const [marco, setMarco] = useState<Marco | null>(null);
  const tarjeta = useRef<HTMLDivElement>(null);
  const def = paso === null ? null : PASOS_RECORRIDO[paso]!;
  const objetivo = def?.objetivo;

  // Measures where the highlighted element is (if visible) and measures again on resize or scroll.
  const medir = useCallback(() => {
    const el = objetivo ? document.querySelector<HTMLElement>(objetivo) : null;
    const r = el?.getBoundingClientRect();
    setMarco(
      r && r.width > 0 && r.height > 0
        ? { top: r.top - 4, left: r.left - 4, width: r.width + 8, height: r.height + 8 }
        : null,
    );
  }, [objetivo]);
  useEffect(() => {
    if (paso === null) return;
    // Measured on the next frame (not inside the effect) and then on resize or scroll.
    const fotograma = requestAnimationFrame(medir);
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      cancelAnimationFrame(fotograma);
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [paso, medir]);

  // On each step focus goes to the main button (for keyboard or screen reader users).
  useEffect(() => {
    if (paso !== null) tarjeta.current?.querySelector<HTMLButtonElement>("button.primary")?.focus();
  }, [paso]);

  // Escape closes the tour.
  useEffect(() => {
    if (paso === null) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === "Escape") fijarPasoRecorrido(null);
    };
    document.addEventListener("keydown", alPulsar);
    return () => document.removeEventListener("keydown", alPulsar);
  }, [paso]);

  if (paso === null || def === null) return null;
  const ultimo = paso === PASOS_RECORRIDO.length - 1;

  function siguiente() {
    if (!def) return;
    if (ultimo) return fijarPasoRecorrido(null);
    fijarPasoRecorrido(paso! + 1);
    if (def.siguienteRuta) router.push(def.siguienteRuta);
  }

  return (
    <>
      {marco && (
        <span
          className="recorrido-marco"
          aria-hidden="true"
          style={{ top: marco.top, left: marco.left, width: marco.width, height: marco.height }}
        />
      )}
      <div
        className="recorrido-tarjeta"
        ref={tarjeta}
        role="dialog"
        aria-modal="false"
        aria-labelledby="recorrido-titulo"
        aria-describedby="recorrido-texto"
      >
        <p className="muted small" style={{ margin: 0 }}>
          {t("tourStep", { n: paso + 1, total: PASOS_RECORRIDO.length })}
        </p>
        <h2 id="recorrido-titulo" style={{ margin: "2px 0 6px", fontSize: "1.05rem" }}>
          {t(def.titulo)}
        </h2>
        <p id="recorrido-texto" className="small" style={{ margin: "0 0 10px" }}>
          {t(def.texto)}
        </p>
        <div className="actions" style={{ border: 0, margin: 0 }}>
          <Boton variante="primary" onClick={siguiente}>
            {t(ultimo ? "tourDone" : "tourNext")}
          </Boton>
          {!ultimo && <Boton onClick={() => fijarPasoRecorrido(null)}>{t("tourSkip")}</Boton>}
        </div>
      </div>
    </>
  );
}
