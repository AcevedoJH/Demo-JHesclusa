"use client";

/**
 * Legal page (notice, privacy, cookies or terms). It shows the content of
 * contenido/legal.ts in the chosen language and turns each cited rule into a direct
 * link to the official text.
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
  /** Long pages carry an index at the start (short ones do not need it). */
  const conIndice = pagina.secciones.length > 4;
  // Version date of THIS document (the same in ES and EN; only the format changes when shown).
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
