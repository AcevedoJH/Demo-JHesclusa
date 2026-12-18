"use client";

/**
 * "Which servers do you want the notice for?" dropdown (Preferences → Notices, server-down email).
 * By default it is "All my servers" (also those you add later). Unfolded there is a checkbox per
 * server to keep only those you care about (e.g. do not warn about the notes one). At least one must always
 * remain: to receive no notice at all, the switch above is turned off.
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
  /** `null` = all. */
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
  // What is stored but no longer exists (deleted server) does not count.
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
      {/* It looks like the page's other dropdowns (same border, padding and arrow), but lets several be ticked. */}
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
