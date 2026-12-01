/**
 * Campo de formulario: etiqueta + control + ayuda opcional.
 * Conecta la etiqueta con el control (htmlFor/id) y la ayuda con el control
 * (aria-describedby) para que los lectores de pantalla lean todo junto.
 */
import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { IconoLapiz } from "./Iconos";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  etiqueta: ReactNode;
  /** Texto de ayuda bajo el campo. */
  ayuda?: ReactNode;
  /** Mensaje de error; si existe, el campo se marca como inválido. */
  error?: ReactNode;
  /** Marca el campo como editable con un lápiz junto a su etiqueta (sin texto: es solo una pista visual). */
  editable?: boolean;
}

export function Campo({ etiqueta, ayuda, error, editable = false, ...atributos }: Props) {
  // useId genera un identificador único y estable para enlazar etiqueta y control.
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const describedBy = [ayuda ? idAyuda : "", error ? idError : ""].filter(Boolean).join(" ");

  return (
    <div className={`field ${editable ? "editable" : ""}`.trim()}>
      <label htmlFor={id}>
        {editable && <IconoLapiz />}
        {etiqueta}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...atributos}
      />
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
