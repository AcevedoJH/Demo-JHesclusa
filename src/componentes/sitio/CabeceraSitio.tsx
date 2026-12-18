"use client";

/**
 * Public site header: brand, menu (How it works · Documentation · Learn · Demo · About us),
 * theme and language preferences and the sign-in button (with a session open: "Go to the panel" plus the person's
 * avatar and name, which open their account menu). "Demo" leads to the `/demo` page (provisional while the demo is
 * being developed; there the link to the real demo is offered when `NEXT_PUBLIC_URL_DEMO` exists).
 *
 * On mobile the menu is a floating box attached to the ☰ button, with the options aligned beside it, which opens
 * with an animation from that corner; at the end it carries the "Menu side" switch (`InterruptorLado`). The whole
 * look is in `app.css` ("Mobile menu beside it").
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Marca } from "@/componentes/estructura/Marca";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { InterruptorLado } from "@/componentes/sitio/InterruptorLado";
import { MenuUsuarioSitio } from "@/componentes/sitio/MenuUsuarioSitio";
import { ETIQUETAS_CABECERA as E } from "@/contenido/sitio";
import { useSesion } from "@/datos/sesion";
import { usePreferencias } from "@/i18n/proveedor";

export function CabeceraSitio() {
  const { idioma } = usePreferencias();
  const { sesion } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const autenticado = sesion.estado === "autenticado";
  const cerrar = () => setAbierto(false);
  const cabecera = useRef<HTMLElement>(null);

  // With the menu unfolded (mobile): tapping outside the header or pressing Escape closes it.
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (cabecera.current && !cabecera.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  return (
    <header className="sitio-cabecera" ref={cabecera}>
      <a className="sitio-saltar" href="#contenido">
        {E.irAContenido[idioma]}
      </a>
      <div className="sitio-cabecera-in">
        <Link href="/" className="sitio-marca" aria-label={E.volverInicio[idioma]}>
          <Marca />
        </Link>
        <button
          type="button"
          className="btn sitio-menu-boton"
          aria-expanded={abierto}
          aria-controls="sitio-nav"
          onClick={() => setAbierto(!abierto)}
        >
          <span aria-hidden="true">{abierto ? "✕" : "☰"}</span>{" "}
          {abierto ? E.cerrarMenu[idioma] : E.abrirMenu[idioma]}
        </button>
        <nav
          id="sitio-nav"
          className={`sitio-nav${abierto ? " abierto" : ""}`}
          aria-label={E.navegacion[idioma]}
        >
          <Link href="/#como-funciona" onClick={cerrar}>
            {E.producto[idioma]}
          </Link>
          <Link href="/#hoja-de-ruta" onClick={cerrar}>
            {E.hoja[idioma]}
          </Link>
          <Link href="/docs" onClick={cerrar}>
            {E.documentacion[idioma]}
          </Link>
          <Link href="/aprender" onClick={cerrar}>
            {E.aprender[idioma]}
          </Link>
          <Link href="/demo" onClick={cerrar}>
            {E.demo[idioma]}
          </Link>
          <Link href="/about" onClick={cerrar}>
            {E.sobre[idioma]}
          </Link>
          <Link
            href={autenticado ? "/inbox" : "/login"}
            className={`btn primary${autenticado ? " sm sitio-ir-panel" : ""}`}
            onClick={cerrar}
          >
            {autenticado ? E.irAlPanel[idioma] : E.entrar[idioma]}
          </Link>
          {/* With a session open: the person's avatar and name, with their account menu. */}
          <MenuUsuarioSitio alElegir={cerrar} />
          {/* The theme lives inside the menu: on mobile it appears on unfolding; on desktop it stays in the row. */}
          <Preferencias variante="tema" />
          {/* Menu side: only seen on mobile; the same setting as accessibility's "Button position". */}
          <InterruptorLado titulo={idioma === "es" ? "Lado del menú" : "Menu side"} />
        </nav>
        {/* The language is always in view, also on mobile (next to the "Menu" button). */}
        <Preferencias variante="idioma" className="sitio-prefs" />
      </div>
    </header>
  );
}
