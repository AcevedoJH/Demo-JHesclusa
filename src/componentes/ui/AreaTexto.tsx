/** Campo de texto de varias líneas: etiqueta + área + ayuda opcional, enlazados para accesibilidad. */
import { useId, type ReactNode, type TextareaHTMLAttributes } from "react";

interface Props extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {
  etiqueta: ReactNode;
  ayuda?: ReactNode;
  /** Pie con varios elementos repartidos en la fila (p. ej. contadores de caracteres y de hashtags). */
  pie?: ReactNode;
}

export function AreaTexto({ etiqueta, ayuda, pie, ...atributos }: Props) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  return (
    <div className="field">
      <label htmlFor={id}>{etiqueta}</label>
      <textarea id={id} aria-describedby={ayuda || pie ? idAyuda : undefined} {...atributos} />
      {ayuda && (
        <div className="hint">
          <span id={idAyuda}>{ayuda}</span>
        </div>
      )}
      {pie && (
        <div className="hint" id={idAyuda}>
          {pie}
        </div>
      )}
    </div>
  );
}
