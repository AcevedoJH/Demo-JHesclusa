"use client";

/**
 * Selector with its own list (alternative to the native `<select>`; there is a simpler `Desplegable` for the inbox) looking like a `<select>`, but whose list ALWAYS opens
 * right below the button and inside the screen (on mobile too). It exists because the native dropdown of some
 * mobile browsers (and of the mobile mode of developer tools) is drawn elsewhere, off screen.
 *
 * Accessible following the "select-only combobox" pattern (WAI-ARIA): button with `role="combobox"`, list with
 * `role="listbox"`, options with `role="option"`. Keyboard: Enter/Space/↓ open; ↑ ↓ Home End move; Enter chooses;
 * Escape closes; Tab closes. Disabled options (`deshabilitada`) look dimmed and cannot be chosen.
 * The label is set by the caller with `<label htmlFor={id}>`.
 */
import { useEffect, useId, useRef, useState } from "react";

export interface OpcionSelectorLista {
  valor: string;
  texto: string;
  deshabilitada?: boolean;
}

interface Props {
  id: string;
  valor: string;
  opciones: readonly OpcionSelectorLista[];
  onChange: (valor: string) => void;
  /** Text when nothing is chosen (empty value). */
  marcador?: string;
  disabled?: boolean;
}

export function SelectorLista({ id, valor, opciones, onChange, marcador = "", disabled }: Props) {
  const idLista = useId();
  const [abierta, setAbierta] = useState(false);
  const [activa, setActiva] = useState(0);
  const raiz = useRef<HTMLDivElement>(null);
  const elegida = opciones.find((o) => o.valor === valor);

  // Closes on outside click.
  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: MouseEvent | TouchEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbierta(false);
    };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("touchstart", fuera);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("touchstart", fuera);
    };
  }, [abierta]);

  // The active option is kept in view within the list.
  useEffect(() => {
    if (abierta)
      raiz.current?.querySelector(`[data-activa="true"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [abierta, activa]);

  function abrir() {
    const i = opciones.findIndex((o) => o.valor === valor && !o.deshabilitada);
    setActiva(
      i >= 0
        ? i
        : Math.max(
            0,
            opciones.findIndex((o) => !o.deshabilitada),
          ),
    );
    setAbierta(true);
  }

  function mover(paso: 1 | -1, desde = activa) {
    let i = desde;
    for (let n = 0; n < opciones.length; n++) {
      i = (i + paso + opciones.length) % opciones.length;
      if (!opciones[i]!.deshabilitada) return setActiva(i);
    }
  }

  function elegir(i: number) {
    const o = opciones[i];
    if (!o || o.deshabilitada) return;
    onChange(o.valor);
    setAbierta(false);
    raiz.current?.querySelector("button")?.focus();
  }

  function alPulsar(e: React.KeyboardEvent) {
    if (!abierta) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        abrir();
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        mover(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        mover(-1);
        break;
      case "Home":
        e.preventDefault();
        mover(1, -1);
        break;
      case "End":
        e.preventDefault();
        mover(-1, 0);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        elegir(activa);
        break;
      case "Escape":
        // Closes only the dropdown (not the window containing it).
        e.preventDefault();
        e.stopPropagation();
        setAbierta(false);
        break;
      case "Tab":
        setAbierta(false);
        break;
    }
  }

  return (
    <div className="sl" ref={raiz}>
      <button
        type="button"
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={abierta}
        aria-controls={idLista}
        aria-activedescendant={abierta ? `${idLista}-${activa}` : undefined}
        disabled={disabled}
        className="sl-boton"
        onClick={() => (abierta ? setAbierta(false) : abrir())}
        onKeyDown={alPulsar}
      >
        <span>{elegida?.texto ?? marcador}</span>
        <span aria-hidden="true" className="sl-flecha">
          ▾
        </span>
      </button>
      {abierta && (
        <ul id={idLista} role="listbox" className="sl-lista" tabIndex={-1}>
          {opciones.map((o, i) => (
            <li
              key={o.valor}
              id={`${idLista}-${i}`}
              role="option"
              aria-selected={o.valor === valor}
              aria-disabled={o.deshabilitada || undefined}
              data-activa={i === activa}
              className={`sl-opcion${i === activa ? " activa" : ""}${o.deshabilitada ? " apagada" : ""}`}
              onMouseEnter={() => !o.deshabilitada && setActiva(i)}
              // `mousedown` (not `click`) and without taking focus from the button: the list does not close before choosing.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => elegir(i)}
            >
              {o.texto}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
