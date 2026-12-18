"use client";

/**
 * Sections of a page as unfoldable titles (same look as the frequently asked questions, but each one
 * loose, without a large frame around). Each title is a button (`aria-expanded`); the page grows only as
 * the person opens sections. "Open all / Close all" for whoever prefers to read it straight through.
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
