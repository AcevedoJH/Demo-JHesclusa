"use client";

/** Página pública «Sobre nosotros» (`/about`): contenido en contenido/paginasSitio.ts (los datos del titular, pendientes). */
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { BotonVolver } from "@/componentes/estructura/BotonVolver";
import { TextoRico } from "@/componentes/estructura/TextoRico";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { SOBRE_NOSOTROS as S } from "@/contenido/paginasSitio";
import { usePreferencias } from "@/i18n/proveedor";

export function PaginaSobreNosotros() {
  const { idioma: i } = usePreferencias();
  return (
    <MarcoPublico>
      <Tarjeta relleno className="legal">
        <h1>{S.titulo[i]}</h1>
        <p className="muted">{S.intro[i]}</p>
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
