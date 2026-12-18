"use client";

/**
 * Panel sidebar: brand, navigation menu, preferences (theme and language), the
 * person's data and sign-out. On narrow screens it is shown as a drawer (class "open").
 */
import { Avatar } from "@/componentes/ui/Avatar";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { IconoCerrar, IconoChevron, IconoFlecha, IconoLapiz } from "@/componentes/ui/Iconos";
import { Marca } from "@/componentes/estructura/Marca";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import {
  esGrupo,
  menuAdminPara,
  menuGeneralPara,
  rutaEnGrupo,
  type ElementoMenu,
  type GrupoMenu,
} from "@/componentes/estructura/navegacion";
import { useModeracion } from "@/componentes/administracion/ProveedorModeracion";
import { useBandeja } from "@/componentes/panel/ProveedorBandeja";
import { useSeccionesOpcional } from "@/componentes/panel/ProveedorSecciones";
import type { RolUsuario, Usuario } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { CLAVE_GRUPO_AJUSTES, guardarAlmacen, leerAlmacen } from "@/lib/preferencias";
import { useTexto } from "@/i18n/proveedor";

/** Text with which each role is shown under the name. */
const ETIQUETA_ROL: Record<RolUsuario, ClaveTexto> = {
  owner: "roleOwner",
  admin: "roleAdmin",
  user: "roleUser",
};

interface Props {
  /** Drawer open (narrow screens only). */
  abierta: boolean;
  /** Menu collapsed (wide screens only): icons only; the content takes the whole width. */
  colapsado: boolean;
  /** Collapses the menu or fixes it open again. */
  onAlternarColapso: () => void;
  usuario: Usuario;
  onCerrarSesion: () => void;
  /** Closes the drawer on mobile (X button in the corner). */
  onCerrarMenu: () => void;
}

export function BarraLateral({
  abierta,
  colapsado,
  onAlternarColapso,
  usuario,
  onCerrarSesion,
  onCerrarMenu,
}: Props) {
  const t = useTexto();
  const ruta = usePathname();
  const { publicaciones } = useBandeja();
  const secciones = useSeccionesOpcional();
  // Menu according to the sections (only categories with connected servers). Without a provider, the usual menu.
  const menuGeneral = menuGeneralPara(
    secciones && !secciones.cargando ? secciones.secciones.map((s) => s.categoria) : null,
  );
  // "Social networks" counter: what is pending on the server being viewed (updated instantly
  // with real-time events) plus what the sections of the category's OTHER servers say.
  const vistos = publicaciones.filter(
    (p) => p.estado === "pending_approval" && !p.enPapelera,
  ).length;
  const elegido = secciones?.elegido("social") ?? null;
  const deOtros =
    secciones?.secciones
      .find((s) => s.categoria === "social")
      ?.servidores.filter((s) => s.id !== elegido?.id)
      .reduce((suma, s) => suma + (s.pendientes ?? 0), 0) ?? 0;
  const pendientes = vistos + deOtros;
  const { abiertos: casosAbiertos } = useModeracion();

  // Only the administration screens this person can use are shown.
  const menuAdmin = menuAdminPara(usuario);

  // Collapsible "Settings" group: `manual` is what the person left by hand (true = open, false =
  // folded); with no value (null) it follows the screen: it opens by itself when inside one of its pages.
  const [manual, setManual] = useState<boolean | null>(() => {
    const v = leerAlmacen(CLAVE_GRUPO_AJUSTES);
    return v === "open" ? true : v === "closed" ? false : null;
  });
  // On navigating to a page of the group while folded, it opens again (adjusted during painting,
  // without effects: it is the pattern React recommends to react to a value change).
  const [rutaVista, setRutaVista] = useState(ruta);
  if (ruta !== rutaVista) {
    setRutaVista(ruta);
    if (manual === false && menuGeneral.some((e) => esGrupo(e) && rutaEnGrupo(e, ruta))) {
      setManual(null);
    }
  }

  /** A menu link; it marks the current screen's one as active. */
  // CAREFUL: it is a function that returns the link (not a component): if it were a component defined
  // in here, each time the menu is repainted React would recreate the links and keyboard focus
  // would be lost.
  function elemento(e: ElementoMenu) {
    const activo = ruta === e.ruta || ruta.startsWith(`${e.ruta}/`);
    return (
      <Link
        key={e.ruta}
        href={e.ruta}
        // With the menu collapsed only icons are seen: the name appears on mouse hover.
        title={colapsado ? t(e.texto) : undefined}
        className={activo ? "active" : ""}
        aria-current={activo ? "page" : undefined}
      >
        <span className="icono-menu">
          <e.icono />
        </span>
        {/* With the menu collapsed the text is hidden from view but screen readers still read it. */}
        <span className="texto">{t(e.texto)}</span>
        {e.contador && (
          <span className="badge">{e.contador === "bandeja" ? pendientes : casosAbiertos}</span>
        )}
      </Link>
    );
  }

  /** A collapsible group (like "Settings"). With the menu collapsed (icons only) it is a single link to its first screen. */
  function grupo(g: GrupoMenu) {
    const dentro = rutaEnGrupo(g, ruta);
    const abierto = manual ?? dentro;
    if (colapsado) {
      const primero = g.hijos[0];
      return (
        <Link
          key={g.id}
          href={primero.ruta}
          title={t(g.texto)}
          className={dentro ? "active" : ""}
          aria-current={dentro ? "true" : undefined}
        >
          <span className="icono-menu">
            <g.icono />
          </span>
          <span className="texto">{t(g.texto)}</span>
        </Link>
      );
    }
    const alternar = () => {
      setManual(!abierto);
      guardarAlmacen(CLAVE_GRUPO_AJUSTES, abierto ? "closed" : "open");
    };
    return (
      <div key={g.id} className="nav-grupo-menu">
        <button
          type="button"
          className={`nav-grupo-btn ${dentro ? "dentro" : ""}`.trim()}
          aria-expanded={abierto}
          aria-controls={`nav-${g.id}`}
          onClick={alternar}
        >
          <span className="texto">{t(g.texto)}</span>
          <span className="nav-chevron" aria-hidden="true">
            <IconoChevron />
          </span>
        </button>
        {abierto && (
          <div id={`nav-${g.id}`} className="nav-sub">
            {g.hijos.map(elemento)}
          </div>
        )}
      </div>
    );
  }

  return (
    <aside
      className={`sidebar ${abierta ? "open" : ""} ${colapsado ? "colapsado" : ""}`.trim()}
      id="barra-lateral"
    >
      <div className="sidebar-head">
        <Marca enlace />
        {/* Double arrow: collapses the menu; with the menu collapsed, it opens it again. */}
        <button
          type="button"
          className="btn sm colapsar-btn"
          aria-expanded={!colapsado}
          aria-controls="barra-lateral"
          aria-label={t(colapsado ? "navPin" : "navCollapse")}
          title={t(colapsado ? "navPin" : "navCollapse")}
          onClick={onAlternarColapso}
        >
          <IconoFlecha />
        </button>
        {/* Mobile only: X in the drawer's corner to close it. */}
        <button
          type="button"
          className="btn sm cerrar-cajon-btn"
          aria-label={t("closeMenu")}
          title={t("closeMenu")}
          onClick={onCerrarMenu}
        >
          <IconoCerrar />
        </button>
      </div>
      <nav className="nav" aria-label={t("navigation")}>
        {menuGeneral.map((e) => (esGrupo(e) ? grupo(e) : elemento(e)))}
        {menuAdmin.length > 0 && (
          <>
            <div className="muted small nav-grupo">
              <span className="texto">{t("nav_admin")}</span>
            </div>
            {menuAdmin.map(elemento)}
          </>
        )}
      </nav>
      <div className="spacer" />
      {/* Theme and language, always visible (also in the mobile drawer), right above the account. */}
      <div className="solo-expandido prefs-menu">
        <Preferencias variante="completo" />
      </div>
      <div className="userbox">
        <Avatar nombre={usuario.nombre} avatar={usuario.avatar} />
        <div className="solo-expandido">
          <div style={{ fontWeight: 600 }}>{usuario.nombre}</div>
          <div className="muted small">{t(ETIQUETA_ROL[usuario.rol])}</div>
        </div>
        {/* Pencil: leads straight to My account's "Profile" card (anchor #perfil). */}
        <Link
          href="/settings/account#perfil"
          className="lapiz solo-expandido"
          aria-label={t("profEditLink")}
          title={t("profEditLink")}
          onClick={onCerrarMenu}
        >
          <IconoLapiz />
        </Link>
      </div>
      <div className="solo-expandido">
        <Boton pequeno onClick={onCerrarSesion} style={{ marginTop: 10 }}>
          {t("logout")}
        </Boton>
      </div>
    </aside>
  );
}
