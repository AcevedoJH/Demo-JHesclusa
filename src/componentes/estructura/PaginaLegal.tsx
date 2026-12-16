"use client";

/**
 * Página legal (aviso, privacidad, cookies o términos). Muestra el contenido de
 * contenido/legal.ts en el idioma elegido y convierte cada norma citada en un enlace
 * directo al texto oficial (regla del titular; doc 10 §15).
 */
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { BotonVolver } from "@/componentes/estructura/BotonVolver";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { NORMAS } from "@/contenido/normas";
import { contenidoLegal, FECHAS_LEGALES, type ClaveLegal } from "@/contenido/legal";
import { TextoRico } from "@/componentes/estructura/TextoRico";
import { usePreferencias } from "@/i18n/proveedor";

export function PaginaLegal({ clave }: { clave: ClaveLegal }) {
  const { idioma, t } = usePreferencias();
  const pagina = contenidoLegal(idioma)[clave];
  /** Las páginas largas llevan índice al principio (las cortas no lo necesitan). */
  const conIndice = pagina.secciones.length > 4;
  // Fecha de versión de ESTE documento (la misma en ES y EN; solo cambia el formato al mostrarla).
  const iso = FECHAS_LEGALES[clave];
  const fecha = iso
    ? new Date(`${iso}T12:00:00Z`).toLocaleDateString(idioma === "en" ? "en-GB" : "es-ES", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : null;

  return (
    <MarcoPublico>
      <Tarjeta relleno className="legal">
        <h1>{pagina.titulo}</h1>
        <p className="muted small">
          {fecha ? (
            <>
              {t("lgUpdatedOn")} <time dateTime={iso ?? undefined}>{fecha}</time>
            </>
          ) : (
            t("lgUpdated")
          )}
        </p>
        {conIndice && (
          <nav className="legal-indice" aria-labelledby="legal-indice-titulo">
            <h2 id="legal-indice-titulo">{t("lgIndex")}</h2>
            <ol>
              {pagina.secciones.map((seccion, i) => (
                <li key={seccion.titulo}>
                  <a href={`#seccion-${i + 1}`}>{seccion.titulo}</a>
                </li>
              ))}
            </ol>
          </nav>
        )}
        {pagina.secciones.map((seccion, i) => (
          <section
            key={seccion.titulo}
            id={`seccion-${i + 1}`}
            aria-labelledby={`seccion-${i + 1}-titulo`}
          >
            <h2 id={`seccion-${i + 1}-titulo`}>{seccion.titulo}</h2>
            <TextoRico texto={seccion.texto} />
            {seccion.normas.length > 0 && (
              <p className="small muted normas">
                {t("lgLaws")}{" "}
                {seccion.normas.map((n, i) => (
                  <span key={n}>
                    {i > 0 && " · "}
                    <a href={NORMAS[n].url} target="_blank" rel="noopener noreferrer">
                      {NORMAS[n].nombre}
                    </a>
                  </span>
                ))}
              </p>
            )}
            {conIndice && (
              <p className="small legal-subir">
                <a href="#legal-indice-titulo">{t("lgToIndex")}</a>
              </p>
            )}
          </section>
        ))}
        <p style={{ marginTop: 18 }}>
          <BotonVolver />
        </p>
      </Tarjeta>
    </MarcoPublico>
  );
}
