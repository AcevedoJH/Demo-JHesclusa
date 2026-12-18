"use client";

/**
 * Expandable list of frequently asked questions. Used by the `/faq` page and the left column of
 * the contact page. Each question opens and closes with its button (aria-expanded).
 */
import Link from "next/link";
import { useState } from "react";
import { IconoDesplegar } from "@/componentes/ui/Iconos";
import { PREGUNTAS_FRECUENTES } from "@/contenido/faq";
import { usePreferencias } from "@/i18n/proveedor";

export function PreguntasFrecuentes({
  nivel = 3,
  limite,
}: {
  nivel?: 2 | 3;
  /** If given, only the first `limite` questions are shown and at the end a "See more" link to /faq. */
  limite?: number;
}) {
  // Heading of each question: h3 if the list sits under an h2 (contact) or h2 if under the h1 (FAQ page).
  const Encabezado = nivel === 2 ? "h2" : "h3";
  const { idioma, t } = usePreferencias();
  const visibles = limite ? PREGUNTAS_FRECUENTES.slice(0, limite) : PREGUNTAS_FRECUENTES;
  const [abiertas, setAbiertas] = useState<string[]>([]);
  const alternar = (id: string) =>
    setAbiertas((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <div className="faq-lista">
      {visibles.map((p) => {
        const abierta = abiertas.includes(p.id);
        return (
          <div key={p.id} className="faq-item">
            <Encabezado>
              <button
                type="button"
                className="help-toggle"
                aria-expanded={abierta}
                aria-controls={`faq-${p.id}`}
                onClick={() => alternar(p.id)}
              >
                <span>{p.pregunta[idioma]}</span>
                <IconoDesplegar />
              </button>
            </Encabezado>
            <div id={`faq-${p.id}`} hidden={!abierta}>
              <p className="small">{p.respuesta[idioma]}</p>
              {p.enlace && <Link href={p.enlace.ruta}>{p.enlace.texto[idioma]}</Link>}
            </div>
          </div>
        );
      })}
      {/* With a limit, the last line leads to the full frequently-asked-questions page. */}
      {limite && PREGUNTAS_FRECUENTES.length > limite && (
        <Link href="/faq" className="faq-mas">
          {t("faqMore")}
        </Link>
      )}
    </div>
  );
}
