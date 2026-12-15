"use client";

/**
 * Menú de la persona en la cabecera del sitio público (portada, docs, aprender…): con la sesión abierta se ve su
 * avatar y su nombre (así sabe que está dentro) y, al pulsarlo, se despliegan los accesos típicos de una cuenta:
 * Mi cuenta, Preferencias, Mis servidores MCP, Tokens y conexión, Privacidad y datos y Cerrar sesión.
 * Es un botón que abre/cierra un panel de enlaces (patrón «disclosure»): se cierra con Escape, al pulsar fuera o
 * al elegir una opción, y funciona con teclado y lector de pantalla.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/componentes/ui/Avatar";
import { IconoChevron } from "@/componentes/ui/Iconos";
import { ETIQUETAS_CABECERA as E } from "@/contenido/sitio";
import { useSesion } from "@/datos/sesion";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";

const OPCIONES: { ruta: string; texto: ClaveTexto }[] = [
  { ruta: "/settings/account", texto: "nav_account" },
  { ruta: "/settings/preferences", texto: "nav_preferences" },
  { ruta: "/servers", texto: "nav_servers" },
  { ruta: "/settings/tokens", texto: "nav_tokens" },
  { ruta: "/settings/privacy", texto: "nav_privacy" },
];

export function MenuUsuarioSitio({ alElegir }: { alElegir?: () => void }) {
  const { idioma, t } = usePreferencias();
  const { sesion, cerrar } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  // Escape y pulsar fuera cierran el panel.
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  if (sesion.estado !== "autenticado") return null;
  const { nombre, avatar } = sesion.usuario;
  const cerrarTodo = () => {
    setAbierto(false);
    alElegir?.();
  };

  return (
    <div className="sitio-usuario" ref={raiz}>
      <button
        type="button"
        className="sitio-usuario-boton"
        aria-expanded={abierto}
        aria-haspopup="true"
        aria-label={`${E.menuUsuario[idioma]}: ${nombre}`}
        onClick={() => setAbierto(!abierto)}
      >
        <Avatar nombre={nombre} avatar={avatar} />
        <span className="sitio-usuario-nombre">{nombre}</span>
        <span className={`sitio-usuario-flecha${abierto ? " abierta" : ""}`}>
          <IconoChevron />
        </span>
      </button>
      {abierto && (
        <div className="sitio-usuario-panel" data-testid="menu-usuario">
          {OPCIONES.map((o) => (
            <Link key={o.ruta} href={o.ruta} onClick={cerrarTodo}>
              {t(o.texto)}
            </Link>
          ))}
          <button
            type="button"
            className="sitio-usuario-salir"
            onClick={() => {
              cerrarTodo();
              void cerrar();
            }}
          >
            {t("logout")}
          </button>
        </div>
      )}
    </div>
  );
}
