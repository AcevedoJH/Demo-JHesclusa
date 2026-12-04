"use client";

/**
 * Lista desplegable de preguntas frecuentes. La usan la página `/faq` y la columna izquierda de
 * la página de contacto. Cada pregunta se abre y se cierra con su botón (aria-expanded).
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
  /** Si se indica, solo se muestran las primeras `limite` preguntas y al final un enlace «Ver más» a /faq. */
  limite?: number;
}) {
  // Encabezado de cada pregunta: h3 si la lista va bajo un h2 (contacto) o h2 si va bajo el h1 (página de FAQ).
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
      {/* Con límite, la última línea lleva a la página completa de preguntas frecuentes. */}
      {limite && PREGUNTAS_FRECUENTES.length > limite && (
        <Link href="/faq" className="faq-mas">
          {t("faqMore")}
        </Link>
      )}
    </div>
  );
}
