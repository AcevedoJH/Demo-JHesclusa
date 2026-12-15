"use client";

/**
 * Barra lateral del panel: marca, menú de navegación, preferencias (tema e idioma), datos de la
 * persona y cierre de sesión. En pantallas estrechas se muestra como un cajón (clase «open»).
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

/** Texto con el que se muestra cada rol bajo el nombre. */
const ETIQUETA_ROL: Record<RolUsuario, ClaveTexto> = {
  owner: "roleOwner",
  admin: "roleAdmin",
  user: "roleUser",
};

interface Props {
  /** Cajón abierto (solo pantallas estrechas). */
  abierta: boolean;
  /** Menú colapsado (solo pantallas anchas): solo iconos; el contenido ocupa todo el ancho. */
  colapsado: boolean;
  /** Contrae el menú o lo vuelve a fijar abierto. */
  onAlternarColapso: () => void;
  usuario: Usuario;
  onCerrarSesion: () => void;
  /** Cierra el cajón en móvil (botón X de la esquina). */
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
  // Menú según las secciones (solo categorías con servidores conectados). Sin proveedor, el menú de siempre.
  const menuGeneral = menuGeneralPara(
    secciones && !secciones.cargando ? secciones.secciones.map((s) => s.categoria) : null,
  );
  // Contador de «Redes sociales»: lo pendiente en el servidor que se está viendo (esto se actualiza al instante
  // con los eventos en tiempo real) más lo que dicen las secciones de los OTROS servidores de la categoría.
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

  // Solo se muestran las pantallas de administración que esta persona puede usar.
  const menuAdmin = menuAdminPara(usuario);

  // Grupo plegable «Ajustes»: `manual` es lo que la persona dejó a mano (true = abierto, false =
  // plegado); sin valor (null) sigue a la pantalla: se abre solo al estar dentro de una de sus páginas.
  const [manual, setManual] = useState<boolean | null>(() => {
    const v = leerAlmacen(CLAVE_GRUPO_AJUSTES);
    return v === "open" ? true : v === "closed" ? false : null;
  });
  // Al navegar a una página del grupo estando plegado, vuelve a abrirse (se ajusta durante el pintado,
  // sin efectos: es el patrón que recomienda React para reaccionar a un cambio de valor).
  const [rutaVista, setRutaVista] = useState(ruta);
  if (ruta !== rutaVista) {
    setRutaVista(ruta);
    if (manual === false && menuGeneral.some((e) => esGrupo(e) && rutaEnGrupo(e, ruta))) {
      setManual(null);
    }
  }

  /** Un enlace del menú; marca como activo el de la pantalla actual. */
  // OJO: es una función que devuelve el enlace (no un componente): si fuera un componente definido
  // aquí dentro, cada vez que el menú se vuelve a pintar React recrearía los enlaces y el foco del
  // teclado se perdería.
  function elemento(e: ElementoMenu) {
    const activo = ruta === e.ruta || ruta.startsWith(`${e.ruta}/`);
    return (
      <Link
        key={e.ruta}
        href={e.ruta}
        // Con el menú colapsado solo se ven iconos: el nombre aparece al dejar el ratón encima.
        title={colapsado ? t(e.texto) : undefined}
        className={activo ? "active" : ""}
        aria-current={activo ? "page" : undefined}
      >
        <span className="icono-menu">
          <e.icono />
        </span>
        {/* Con el menú colapsado el texto se oculta a la vista pero lo siguen leyendo los lectores de pantalla. */}
        <span className="texto">{t(e.texto)}</span>
        {e.contador && (
          <span className="badge">{e.contador === "bandeja" ? pendientes : casosAbiertos}</span>
        )}
      </Link>
    );
  }

  /** Un grupo plegable (como «Ajustes»). Con el menú colapsado (solo iconos) es un único enlace a su primera pantalla. */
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
        {/* Doble flecha: contrae el menú; con el menú colapsado, lo vuelve a abrir. */}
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
        {/* Solo móvil: X en la esquina del cajón para cerrarlo. */}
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
      {/* Tema e idioma, siempre visibles (también en el cajón móvil), justo encima de la cuenta. */}
      <div className="solo-expandido prefs-menu">
        <Preferencias variante="completo" />
      </div>
      <div className="userbox">
        <Avatar nombre={usuario.nombre} avatar={usuario.avatar} />
        <div className="solo-expandido">
          <div style={{ fontWeight: 600 }}>{usuario.nombre}</div>
          <div className="muted small">{t(ETIQUETA_ROL[usuario.rol])}</div>
        </div>
        {/* Lápiz: lleva directo a la tarjeta «Perfil» de Mi cuenta (ancla #perfil). */}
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
