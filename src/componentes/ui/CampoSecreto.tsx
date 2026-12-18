"use client";

/**
 * Field for a SECRET (token, signing key...): always hidden, with a "View" button that shows it
 * only for a few seconds and hides it again by itself. It serves to check you did not make a mistake when
 * copying and pasting, without leaving the secret in view (for example, if someone looks at the screen).
 *
 * Only WHAT THE PERSON IS TYPING can be seen: already stored secrets never come back to the
 * browser, so there is nothing to show of them.
 *
 * Accessibility: the button says how long it will be shown and the state is announced through `aria-pressed`;
 * the field is hidden again on leaving it and on closing the window.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { useTexto } from "@/i18n/proveedor";

/** Seconds the secret is visible before hiding itself. */
export const SEGUNDOS_VISIBLE = 3;

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "type"> {
  etiqueta: ReactNode;
  ayuda?: ReactNode;
}

export function CampoSecreto({ etiqueta, ayuda, onBlur, ...atributos }: Props) {
  const t = useTexto();
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const [visible, setVisible] = useState(false);
  // Timer that hides it again (stored so it can be cancelled).
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelar = () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = null;
  };
  // On unmounting (e.g. on closing the window) the timer is cancelled.
  useEffect(() => cancelar, []);

  function alternar() {
    cancelar();
    if (visible) return setVisible(false);
    setVisible(true);
    temporizador.current = setTimeout(() => setVisible(false), SEGUNDOS_VISIBLE * 1000);
  }

  return (
    <div className="field">
      <label htmlFor={id}>{etiqueta}</label>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={ayuda ? idAyuda : undefined}
          style={{ flex: 1 }}
          onBlur={(e) => {
            // On leaving the field it is hidden (unless focus moves to the "View" button itself).
            if (!(e.relatedTarget instanceof HTMLElement && e.relatedTarget.dataset.ver === id)) {
              cancelar();
              setVisible(false);
            }
            onBlur?.(e);
          }}
          {...atributos}
        />
        <button
          type="button"
          className="btn sm"
          data-ver={id}
          aria-pressed={visible}
          onClick={alternar}
        >
          {visible ? t("secretHide") : t("secretShow", { s: SEGUNDOS_VISIBLE })}
        </button>
      </div>
      {ayuda && (
        <div className="hint">
          <span id={idAyuda}>{ayuda}</span>
        </div>
      )}
    </div>
  );
}
