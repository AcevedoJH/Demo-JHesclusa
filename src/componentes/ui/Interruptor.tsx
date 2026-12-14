/**
 * Interruptor (switch) de encendido y apagado. Es un botón con `role="switch"` y `aria-checked`: los lectores de
 * pantalla lo anuncian como «activado/desactivado» y se maneja con Tab y Espacio/Intro.
 *
 * Es CONTROLADO: el estado lo manda quien lo usa (`activado`) y pulsarlo solo AVISA (`onCambio`); no se mueve solo.
 * Así, si encender exige pasos antes (elegir método, escribir la contraseña…), el interruptor sigue apagado hasta
 * que la cuenta cambie de verdad.
 */
import type { ButtonHTMLAttributes } from "react";

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "role"> {
  activado: boolean;
  /** Nombre accesible: obligatorio, porque el interruptor no lleva texto dentro. */
  "aria-label": string;
  onCambio: () => void;
}

export function Interruptor({ activado, onCambio, className, ...resto }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activado}
      className={`switch${className ? ` ${className}` : ""}`}
      onClick={onCambio}
      {...resto}
    >
      <span className="switch-bola" aria-hidden="true" />
    </button>
  );
}
