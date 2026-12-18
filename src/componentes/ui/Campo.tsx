/**
 * Form field: label + control + optional help.
 * It connects the label to the control (htmlFor/id) and the help to the control
 * (aria-describedby) so screen readers read everything together.
 *
 * PASSWORDS: every `type="password"` field carries an "eye" that shows what was typed while it is held on
 * (to check you did not make a typo). It always starts hidden and hides again when the field unmounts
 * (changing screen). It is only what the person is typing: nothing stored comes back to the browser.
 */
"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { useTexto } from "@/i18n/proveedor";
import { IconoLapiz, IconoOjo, IconoOjoTachado } from "./Iconos";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  etiqueta: ReactNode;
  /** Help text under the field. */
  ayuda?: ReactNode;
  /** Error message; if present, the field is marked invalid. */
  error?: ReactNode;
  /** Marks the field as editable with a pencil next to its label (no text: it is only a visual hint). */
  editable?: boolean;
}

/** The eye button, separate so only passwords need the text provider. */
function BotonOjo({ visible, alternar }: { visible: boolean; alternar: () => void }) {
  const t = useTexto();
  const etiqueta = visible ? t("pwHideField") : t("pwShowField");
  return (
    <button
      type="button"
      className="campo-clave-ojo"
      aria-pressed={visible}
      aria-label={etiqueta}
      title={etiqueta}
      onClick={alternar}
    >
      {visible ? <IconoOjoTachado /> : <IconoOjo />}
    </button>
  );
}

export function Campo({ etiqueta, ayuda, error, editable = false, ...atributos }: Props) {
  // useId generates a unique, stable identifier to link label and control.
  const id = useId();
  const [visible, setVisible] = useState(false);
  const esClave = atributos.type === "password";
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const describedBy = [ayuda ? idAyuda : "", error ? idError : ""].filter(Boolean).join(" ");

  return (
    <div className={`field ${editable ? "editable" : ""}`.trim()}>
      <label htmlFor={id}>
        {editable && <IconoLapiz />}
        {etiqueta}
      </label>
      {esClave ? (
        <div className="campo-clave">
          <input
            id={id}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy || undefined}
            {...atributos}
            type={visible ? "text" : "password"}
          />
          <BotonOjo visible={visible} alternar={() => setVisible((v) => !v)} />
        </div>
      ) : (
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          {...atributos}
        />
      )}
      {ayuda && (
        <div className="hint">
          <span id={idAyuda}>{ayuda}</span>
        </div>
      )}
      {error && (
        <div className="hint over" role="alert" id={idError}>
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
