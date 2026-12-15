"use client";

/**
 * Desplegable «¿De qué servidores quieres el aviso?» (Preferencias → Avisos, correo de servidor caído).
 * Por defecto vale «Todos mis servidores» (también los que añadas después). Al desplegarlo hay una casilla por
 * servidor para quedarte solo con los que te importan (p. ej. no avisar del de notas). Siempre debe quedar al menos
 * uno: para no recibir ningún aviso se apaga el interruptor de arriba.
 */
import { useId, useState } from "react";
import { Casilla } from "@/componentes/ui/Casilla";
import { useTexto } from "@/i18n/proveedor";

export interface ServidorElegible {
  id: string;
  nombre: string;
}

interface Props {
  servidores: ServidorElegible[];
  /** `null` = todos. */
  seleccion: string[] | null;
  disabled?: boolean;
  onCambio: (seleccion: string[] | null) => void;
}

export function SelectorServidoresCaida({ servidores, seleccion, disabled, onCambio }: Props) {
  const t = useTexto();
  const idPanel = useId();
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState(false);
  const ids = servidores.map((s) => s.id);
  // Lo guardado que ya no existe (servidor borrado) no cuenta.
  const marcados = seleccion === null ? ids : ids.filter((id) => seleccion.includes(id));

  function alternar(id: string) {
    const ya = marcados.includes(id);
    const nuevos = ya ? marcados.filter((x) => x !== id) : [...marcados, id];
    if (nuevos.length === 0) {
      setAviso(true);
      return;
    }
    setAviso(false);
    onCambio(nuevos.length === ids.length ? null : nuevos);
  }

  const resumen =
    seleccion === null || marcados.length === ids.length
      ? t("avSetDownAll")
      : t("avSetDownSome", { n: marcados.length, total: ids.length });

  return (
    <div className="field field-selector-multi" data-testid="selector-servidores-caida">
      <label id={`${idPanel}-lbl`}>{t("avSetDownScopeLbl")}</label>
      {/* Se ve igual que los demás desplegables de la página (mismo borde, relleno y flecha), pero deja marcar varios. */}
      <button
        type="button"
        className="select-multi"
        aria-expanded={abierto}
        aria-controls={idPanel}
        aria-labelledby={`${idPanel}-lbl ${idPanel}-btn`}
        disabled={disabled}
        onClick={() => setAbierto(!abierto)}
      >
        <span id={`${idPanel}-btn`}>{resumen}</span>
        <span className="select-multi-flecha" aria-hidden="true" />
      </button>
      {abierto && (
        <div
          id={idPanel}
          role="group"
          aria-labelledby={`${idPanel}-lbl`}
          className="select-multi-panel"
        >
          {servidores.length === 0 ? (
            <p className="muted small">{t("avSetDownNone")}</p>
          ) : (
            <>
              <Casilla
                checked={seleccion === null}
                disabled={disabled}
                onChange={() => {
                  setAviso(false);
                  onCambio(null);
                }}
              >
                {t("avSetDownAll")}
              </Casilla>
              {servidores.map((s) => (
                <Casilla
                  key={s.id}
                  checked={marcados.includes(s.id)}
                  disabled={disabled}
                  onChange={() => alternar(s.id)}
                >
                  {s.nombre}
                </Casilla>
              ))}
            </>
          )}
          {aviso && (
            <p className="small" role="status">
              {t("avSetDownLast")}
            </p>
          )}
        </div>
      )}
      <p className="muted small">{t("avSetDownScopeHint")}</p>
    </div>
  );
}
