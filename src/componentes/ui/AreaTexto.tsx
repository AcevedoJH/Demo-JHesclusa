/** Campo de texto de varias líneas: etiqueta + área + ayuda opcional, enlazados para accesibilidad. */
import { useId, type ReactNode, type TextareaHTMLAttributes } from "react";

interface Props extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {
  etiqueta: ReactNode;
  ayuda?: ReactNode;
}

export function AreaTexto({ etiqueta, ayuda, ...atributos }: Props) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  return (
    <div className="field">
      <label htmlFor={id}>{etiqueta}</label>
      <textarea id={id} aria-describedby={ayuda ? idAyuda : undefined} {...atributos} />
      {ayuda && (
        <div className="hint">
          <span id={idAyuda}>{ayuda}</span>
        </div>
      )}
    </div>
  );
}
