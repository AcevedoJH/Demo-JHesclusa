/** Multi-line text field: label + area + optional help, linked for accessibility. */
import { useId, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import { IconoLapiz } from "./Iconos";

interface Props extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {
  etiqueta: ReactNode;
  ayuda?: ReactNode;
  /** Footer with several elements spread across the row (e.g. character and hashtag counters). */
  pie?: ReactNode;
  /** Marks the field as editable with a pencil next to its label. */
  editable?: boolean;
  /** Reference to the area (to move focus to it from elsewhere). */
  ref?: Ref<HTMLTextAreaElement>;
}

export function AreaTexto({ etiqueta, ayuda, pie, editable = false, ...atributos }: Props) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  return (
    <div className={`field ${editable ? "editable" : ""}`.trim()}>
      <label htmlFor={id}>
        {editable && <IconoLapiz />}
        {etiqueta}
      </label>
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
