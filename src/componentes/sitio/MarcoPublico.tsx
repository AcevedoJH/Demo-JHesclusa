"use client";

/**
 * Marco de las páginas públicas que no son la portada (legales, contacto, denuncias, preguntas frecuentes,
 * documentación y tutoriales): la MISMA cabecera que la portada (marca que vuelve al inicio, menú, preferencias y
 * botón «Iniciar sesión» / «Ir al panel»), el contenido y el pie legal. Así, estés donde estés, siempre hay una
 * salida a cualquier otra parte (pedido del titular, 2026-12-04).
 *
 * `ancho` ensancha el contenido (el contacto lleva dos columnas).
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
      {/* Accesibilidad a mano en todo el sitio público (2026-12-17). */}
      <BotonAccesibilidad />
    </div>
  );
}
