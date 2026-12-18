"use client";

/**
 * Frame of the public pages that are not the home page (legal, contact, reports, frequently asked questions,
 * documentation and tutorials): the SAME header as the home page (brand that returns to the start, menu, preferences and
 * "Sign in" / "Go to the panel" button), the content and the legal footer. This way, wherever you are, there is always
 * a way out to any other part.
 *
 * `ancho` widens the content (contact has two columns).
 */
import type { ReactNode } from "react";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { BotonAccesibilidad } from "@/componentes/sitio/BotonAccesibilidad";
import { CabeceraSitio } from "@/componentes/sitio/CabeceraSitio";
import { seguirLinterna } from "@/componentes/sitio/linterna";

export function MarcoPublico({
  children,
  ancho = false,
}: {
  children: ReactNode;
  ancho?: boolean;
}) {
  return (
    <div className="sitio" onPointerMove={seguirLinterna}>
      <CabeceraSitio />
      <main id="contenido" tabIndex={-1} className={`sitio-pagina legal${ancho ? " ancho" : ""}`}>
        {children}
      </main>
      <PieLegal />
      {/* Accessibility by hand across the whole public site. */}
      <BotonAccesibilidad />
    </div>
  );
}
