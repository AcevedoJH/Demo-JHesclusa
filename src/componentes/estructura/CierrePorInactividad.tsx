"use client";

/**
 * Closes the session after the time without activity the person chose (Preferences → Security).
 *  - It counts ONLY the person's activity (mouse, keyboard, touch, scrolling), not automatic requests.
 *  - The instant of the last activity is shared between tabs (localStorage).
 *  - It tells the API about its activity at most every 20 s: the server also closes the session on its own.
 *  - A minute before it warns with a window ("Stay signed in").
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { Modal } from "@/componentes/ui/Modal";
import { useDatos } from "@/datos/fuente";
import { useSesion } from "@/datos/sesion";
import { useTexto } from "@/i18n/proveedor";
import {
  CLAVE_ACTIVIDAD,
  CLAVE_MOTIVO_SALIDA,
  inactividadActual,
  SEGUNDOS_AVISO_INACTIVIDAD,
  suscribirInactividad,
} from "@/lib/inactividad";

const CADA_MS = 5000;
const PING_CADA_MS = 20_000;

function leerActividad(): number {
  try {
    return Number(localStorage.getItem(CLAVE_ACTIVIDAD)) || 0;
  } catch {
    return 0;
  }
}

export function CierrePorInactividad() {
  const t = useTexto();
  const datos = useDatos();
  const { cerrar, caducar } = useSesion();
  const minutos = useSyncExternalStore(suscribirInactividad, inactividadActual, () => null);
  const [restantes, setRestantes] = useState<number | null>(null);
  const ultimoPing = useRef(0);
  const marcarRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (minutos === null) return;
    const limite = minutos * 60_000;
    let cerrando = false;
    let ultimaLocal = Date.now();

    const marcar = () => {
      const ahora = Date.now();
      ultimaLocal = ahora;
      try {
        localStorage.setItem(CLAVE_ACTIVIDAD, String(ahora));
      } catch {
        /* no storage: only this tab counts */
      }
      if (ahora - ultimoPing.current >= PING_CADA_MS) {
        ultimoPing.current = ahora;
        void datos.ajustes.registrarActividad().catch(() => undefined);
      }
    };
    marcarRef.current = marcar;
    marcar();

    // The mouse moves a lot: it is noted at most once per second.
    let ultimoMovimiento = 0;
    const alMover = () => {
      const ahora = Date.now();
      if (ahora - ultimoMovimiento > 1000) {
        ultimoMovimiento = ahora;
        marcar();
      }
    };
    const eventos: [string, EventListener][] = [
      ["pointerdown", marcar],
      ["keydown", marcar],
      ["touchstart", marcar],
      ["wheel", alMover],
      ["scroll", alMover],
      ["mousemove", alMover],
    ];
    for (const [e, f] of eventos) window.addEventListener(e, f, { passive: true, capture: true });

    const vigilar = () => {
      if (cerrando) return;
      const ultima = Math.max(ultimaLocal, leerActividad());
      const inactivo = Date.now() - ultima;
      if (inactivo >= limite) {
        cerrando = true;
        try {
          sessionStorage.setItem(CLAVE_MOTIVO_SALIDA, "idle");
        } catch {
          /* it does not matter */
        }
        void cerrar()
          .catch(() => undefined)
          .finally(() => caducar());
        return;
      }
      const faltan = Math.ceil((limite - inactivo) / 1000);
      setRestantes(faltan <= SEGUNDOS_AVISO_INACTIVIDAD ? faltan : null);
    };
    const reloj = setInterval(vigilar, CADA_MS);
    return () => {
      clearInterval(reloj);
      for (const [e, f] of eventos) window.removeEventListener(e, f, { capture: true });
      setRestantes(null);
    };
  }, [minutos, datos, cerrar, caducar]);

  return (
    <Modal
      abierto={restantes !== null}
      titulo={t("idleTitle")}
      onCerrar={() => marcarRef.current()}
      soloConBoton
      etiquetaCerrar={t("idleStay")}
    >
      <p>{t("idleBody", { n: restantes ?? 0 })}</p>
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton variante="primary" onClick={() => marcarRef.current()}>
          {t("idleStay")}
        </Boton>
      </div>
    </Modal>
  );
}
