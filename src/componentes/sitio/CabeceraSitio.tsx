"use client";

/**
 * Cabecera del sitio público (doc 35 §3): marca, menú (Cómo funciona · Documentación · Aprender · Demo),
 * preferencias de tema e idioma y el botón de entrada (con la sesión abierta: «Ir al panel» más el avatar y el nombre
 * de la persona, que abren su menú de cuenta). «Demo» queda deshabilitado («Próximamente») mientras
 * no exista su dirección (`NEXT_PUBLIC_URL_DEMO`); cuando exista, es un enlace fijo y sin parámetros al panel
 * de la demo (proyecto aparte, doc 29), sin pasar por el acceso real.
 */
import Link from "next/link";
import { useState } from "react";
import { Marca } from "@/componentes/estructura/Marca";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { MenuUsuarioSitio } from "@/componentes/sitio/MenuUsuarioSitio";
import { ETIQUETAS_CABECERA as E, URL_DEMO } from "@/contenido/sitio";
import { useSesion } from "@/datos/sesion";
import { usePreferencias } from "@/i18n/proveedor";

export function CabeceraSitio() {
  const { idioma } = usePreferencias();
  const { sesion } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const autenticado = sesion.estado === "autenticado";
  const cerrar = () => setAbierto(false);

  return (
    <header className="sitio-cabecera">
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
          {URL_DEMO ? (
            <a href={URL_DEMO} rel="noopener">
              {E.demo[idioma]}
            </a>
          ) : (
            <span className="sitio-nav-pronto" aria-disabled="true">
              {E.demo[idioma]} <small>({E.demoPronto[idioma]})</small>
            </span>
          )}
          <Link
            href={autenticado ? "/inbox" : "/login"}
            className={`btn primary${autenticado ? " sm sitio-ir-panel" : ""}`}
            onClick={cerrar}
          >
            {autenticado ? E.irAlPanel[idioma] : E.entrar[idioma]}
          </Link>
          {/* Con la sesión abierta: avatar y nombre de la persona, con su menú de cuenta. */}
          <MenuUsuarioSitio alElegir={cerrar} />
          {/* El tema vive dentro del menú: en móvil sale al desplegarlo; en escritorio queda en la fila. */}
          <Preferencias variante="tema" />
        </nav>
        {/* El idioma siempre a la vista, también en móvil (junto al botón «Menú»). */}
        <Preferencias variante="idioma" className="sitio-prefs" />
      </div>
    </header>
  );
}
