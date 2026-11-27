"use client";

/**
 * Campo para un SECRETO (token, clave de firma...): siempre oculto, con un botón «Ver» que lo muestra
 * solo unos segundos y lo vuelve a ocultar solo. Sirve para comprobar que no te has equivocado al
 * copiar y pegar, sin dejar el secreto a la vista (por ejemplo, si alguien mira la pantalla).
 *
 * Solo se puede ver LO QUE LA PERSONA ESTÁ ESCRIBIENDO: los secretos ya guardados nunca vuelven al
 * navegador (doc 06), así que no hay nada que mostrar de ellos.
 *
 * Accesibilidad: el botón dice cuánto tiempo se mostrará y el estado se anuncia por `aria-pressed`;
 * el campo se vuelve a ocultar al salir de él y al cerrar la ventana.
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

/** Segundos que se ve el secreto antes de ocultarse solo. */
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
  // Temporizador que lo vuelve a ocultar (se guarda para poder cancelarlo).
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelar = () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = null;
  };
  // Al desmontar (p. ej. al cerrar la ventana) se cancela el temporizador.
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
            // Al salir del campo se oculta (salvo que el foco pase al propio botón «Ver»).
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
