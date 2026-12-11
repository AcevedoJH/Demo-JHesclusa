/**
 * Campo de formulario: etiqueta + control + ayuda opcional.
 * Conecta la etiqueta con el control (htmlFor/id) y la ayuda con el control
 * (aria-describedby) para que los lectores de pantalla lean todo junto.
 *
 * CONTRASEÑAS: todo campo `type="password"` lleva un «ojito» que deja ver lo escrito mientras se pulsa activado
 * (para comprobar que no te has equivocado al teclear). Empieza siempre oculto y se vuelve a ocultar al desmontarse
 * el campo (cambiar de pantalla). Es solo lo que la persona está escribiendo: nada guardado vuelve al navegador.
 */
"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { useTexto } from "@/i18n/proveedor";
import { IconoLapiz, IconoOjo, IconoOjoTachado } from "./Iconos";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  etiqueta: ReactNode;
  /** Texto de ayuda bajo el campo. */
  ayuda?: ReactNode;
  /** Mensaje de error; si existe, el campo se marca como inválido. */
  error?: ReactNode;
  /** Marca el campo como editable con un lápiz junto a su etiqueta (sin texto: es solo una pista visual). */
  editable?: boolean;
}

/** El botón del ojito, aparte para que solo las contraseñas necesiten el proveedor de textos. */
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
  // useId genera un identificador único y estable para enlazar etiqueta y control.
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
