"use client";

/**
 * Desplegable propio (botón + lista «listbox») que sustituye al <select> nativo allí donde la lista
 * nativa se colocaría mal (hoja de la bandeja en el móvil). La lista sale justo debajo del botón, con su
 * mismo ancho. Teclado: flechas, Intro/espacio, Esc (cierra solo el desplegable) y Tab.
 */
import { useEffect, useId, useRef, useState } from "react";
import { IconoChevronSelector } from "./Iconos";

export interface OpcionDesplegable<T extends string> {
  valor: T;
  texto: string;
}

interface Props<T extends string> {
  etiqueta: string;
  valor: T;
  opciones: OpcionDesplegable<T>[];
  onCambio: (valor: T) => void;
  /** Se avisa al abrir/cerrar (la hoja móvil crece para que quepa la lista). */
  onAbrir?: (abierto: boolean) => void;
  className?: string;
  /** Botón de acción principal (azul, como «primary»): para desplegables que ofrecen AÑADIR algo. */
  primario?: boolean;
}

export function Desplegable<T extends string>({
  etiqueta,
  valor,
  opciones,
  onCambio,
  onAbrir,
  className = "",
  primario = false,
}: Props<T>) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const actual = opciones.find((o) => o.valor === valor) ?? opciones[0];

  const cambiar = (abrir: boolean, devolverFoco = false) => {
    setAbierto(abrir);
    onAbrir?.(abrir);
    if (!abrir && devolverFoco) boton.current?.focus();
  };

  // Al abrir, el foco pasa a la opción elegida; al pulsar fuera, se cierra.
  useEffect(() => {
    if (!abierto) return;
    (
      lista.current?.querySelector<HTMLElement>('[aria-selected="true"]') ??
      lista.current?.querySelector<HTMLElement>("li")
    )?.focus();
    const fuera = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) {
        setAbierto(false);
        onAbrir?.(false);
      }
    };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto, onAbrir]);

  const elegir = (v: T) => {
    cambiar(false, true);
    if (v !== valor) onCambio(v);
  };

  return (
    <div ref={raiz} className={`dd ${className}`.trim()}>
      <span className="muted small" id={`${id}-l`}>
        {etiqueta}
      </span>
      <button
        ref={boton}
        type="button"
        className={primario ? "dd-btn primary" : "dd-btn"}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-labelledby={`${id}-l ${id}-v`}
        onClick={() => cambiar(!abierto, abierto)}
        onKeyDown={(e) => {
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !abierto) {
            e.preventDefault();
            cambiar(true);
          }
        }}
      >
        <span id={`${id}-v`}>{actual?.texto}</span>
        <IconoChevronSelector />
      </button>
      {abierto && (
        <ul
          ref={lista}
          className="dd-list"
          role="listbox"
          aria-labelledby={`${id}-l`}
          onKeyDown={(e) => {
            const li = (e.target as HTMLElement).closest("li");
            if (!li) return;
            if (e.key === "Escape") {
              // Cierra solo el desplegable: se marca el evento para que la hoja que lo contiene lo ignore.
              e.preventDefault();
              e.stopPropagation();
              cambiar(false, true);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              ((li.nextElementSibling ?? li) as HTMLElement).focus();
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              ((li.previousElementSibling ?? li) as HTMLElement).focus();
            } else if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              elegir(li.dataset.valor as T);
            } else if (e.key === "Tab") cambiar(false);
          }}
        >
          {opciones.map((o) => (
            <li
              key={o.valor}
              role="option"
              tabIndex={-1}
              data-valor={o.valor}
              aria-selected={o.valor === valor}
              onClick={() => elegir(o.valor)}
            >
              {o.texto}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
