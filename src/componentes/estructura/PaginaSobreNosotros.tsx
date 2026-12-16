"use client";

/** Página pública «Sobre nosotros» (`/about`): contenido en contenido/paginasSitio.ts (los datos del titular, pendientes). */
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { BotonVolver } from "@/componentes/estructura/BotonVolver";
import { TextoRico } from "@/componentes/estructura/TextoRico";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { SOBRE_NOSOTROS as S } from "@/contenido/paginasSitio";
import { TITULAR } from "@/configuracion/titular";
import { usePreferencias } from "@/i18n/proveedor";

/** Portafolio personal del titular: dominio raíz del subdominio de este sitio (solo se enseña en «Sobre nosotros»). */
const PORTAFOLIO = "https://acevedojavier.dev";

export function PaginaSobreNosotros() {
  const { idioma: i } = usePreferencias();
  return (
    <MarcoPublico>
      <Tarjeta relleno className="legal">
        <h1>{S.titulo[i]}</h1>
        <p className="muted">{S.intro[i]}</p>
        {/* Mini tarjeta de presentación: los mismos datos que el aviso legal. */}
        <section aria-labelledby="sobre-quien" className="tarjeta-titular">
          <h2 id="sobre-quien">{S.tarjeta.titulo[i]}</h2>
          <p style={{ margin: "0 0 4px" }}>
            <b>{TITULAR.nombre}</b>
            <br />
            <span className="muted">{S.tarjeta.rol[i]}</span>
          </p>
          <ul style={{ listStyle: "none", padding: 0, margin: "0 0 8px" }}>
            <li>
              <b>{S.tarjeta.etiquetas.nif[i]}:</b> {TITULAR.nif}
            </li>
            <li>
              <b>{S.tarjeta.etiquetas.domicilio[i]}:</b> {TITULAR.direccion}
            </li>
            <li>
              <b>{S.tarjeta.etiquetas.correo[i]}:</b>{" "}
              <a href={`mailto:${TITULAR.correoContacto}`}>{TITULAR.correoContacto}</a>
            </li>
            <li>
              <b>{S.tarjeta.etiquetas.portafolio[i]}:</b>{" "}
              <a href={PORTAFOLIO} target="_blank" rel="noopener noreferrer">
                acevedojavier.dev
              </a>
            </li>
          </ul>
          <TextoRico texto={S.tarjeta.aviso[i]} />
        </section>
        {S.secciones.map((s) => (
          <section key={s.id} aria-labelledby={`sobre-${s.id}`}>
            <h2 id={`sobre-${s.id}`}>{s.titulo[i]}</h2>
            <TextoRico texto={s.texto[i]} />
          </section>
        ))}
        <p style={{ marginTop: 12 }}>
          <BotonVolver />
        </p>
      </Tarjeta>
    </MarcoPublico>
  );
}
