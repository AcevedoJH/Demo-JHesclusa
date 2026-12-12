"use client";

/**
 * Secciones de una página como títulos desplegables (mismo aspecto que las preguntas frecuentes, pero cada una
 * suelta, sin un marco grande alrededor). Cada título es un botón (`aria-expanded`); la página crece solo a medida
 * que la persona abre secciones. «Abrir todo / Cerrar todo» para quien prefiere leerlo seguido.
 */
import { useState } from "react";
import { TextoRico } from "@/componentes/estructura/TextoRico";
import { IconoDesplegar } from "@/componentes/ui/Iconos";
import { usePreferencias } from "@/i18n/proveedor";

interface Seccion {
  titulo: { es: string; en: string };
  texto: { es: string; en: string };
}

export function Desplegables({ secciones }: { secciones: readonly Seccion[] }) {
  const { idioma: i } = usePreferencias();
  const [abiertas, setAbiertas] = useState<string[]>([]);
  const todas = abiertas.length === secciones.length;
  const alternar = (id: string) =>
    setAbiertas((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  return (
    <div className="desplegables">
      <p className="small desplegables-todo">
        <button
          type="button"
          className="enlace-boton"
          onClick={() => setAbiertas(todas ? [] : secciones.map((s) => s.titulo.es))}
        >
          {todas
            ? i === "es"
              ? "Cerrar todo"
              : "Close all"
            : i === "es"
              ? "Abrir todo"
              : "Open all"}
        </button>
      </p>
      <div className="faq-lista">
        {secciones.map((s, n) => {
          const id = s.titulo.es;
          const abierta = abiertas.includes(id);
          return (
            <div key={id} className="faq-item">
              <h2>
                <button
                  type="button"
                  className="help-toggle"
                  aria-expanded={abierta}
                  aria-controls={`desp-${n}`}
                  onClick={() => alternar(id)}
                >
                  <span>{s.titulo[i]}</span>
                  <IconoDesplegar />
                </button>
              </h2>
              <div id={`desp-${n}`} hidden={!abierta}>
                <TextoRico texto={s.texto[i]} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
