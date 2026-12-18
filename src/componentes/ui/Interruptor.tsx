/**
 * On/off switch. It is a button with `role="switch"` and `aria-checked`: screen readers
 * announce it as "on/off" and it is operated with Tab and Space/Enter.
 *
 * It is CONTROLLED: the state is set by whoever uses it (`activado`) and pressing it only NOTIFIES (`onCambio`); it does not move by itself.
 * This way, if turning on requires steps first (choosing a method, typing the password…), the switch stays off until
 * the account really changes.
 */
import type { ButtonHTMLAttributes } from "react";

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "role"> {
  activado: boolean;
  /** Accessible name: mandatory, because the switch carries no text inside. */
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
