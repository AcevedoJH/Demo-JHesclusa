"use client";

/**
 * Cierra la sesión tras el tiempo sin actividad que la persona eligió (Preferencias → Seguridad).
 *  - Cuenta SOLO la actividad de la persona (ratón, teclado, toque, desplazamiento), no las peticiones automáticas.
 *  - El instante de la última actividad se comparte entre pestañas (localStorage).
 *  - Avisa a la API de su actividad como mucho cada 20 s: el servidor también cierra la sesión por su cuenta.
 *  - Un minuto antes avisa con una ventana («Seguir conectado»).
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
        /* sin almacenamiento: solo cuenta esta pestaña */
      }
      if (ahora - ultimoPing.current >= PING_CADA_MS) {
        ultimoPing.current = ahora;
        void datos.ajustes.registrarActividad().catch(() => undefined);
      }
    };
    marcarRef.current = marcar;
    marcar();

    // El ratón se mueve mucho: se anota como mucho cada segundo.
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
          /* da igual */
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
