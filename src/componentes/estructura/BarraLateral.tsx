"use client";

/**
 * Barra lateral del panel: marca, menú de navegación, preferencias (tema e idioma), datos de la
 * persona y cierre de sesión. En pantallas estrechas se muestra como un cajón (clase «open»).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Boton } from "@/componentes/ui/Boton";
import { IconoCerrar, IconoFlecha } from "@/componentes/ui/Iconos";
import { Marca } from "@/componentes/estructura/Marca";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import {
  MENU_GENERAL,
  menuAdminPara,
  type ElementoMenu,
} from "@/componentes/estructura/navegacion";
import { useModeracion } from "@/componentes/administracion/ProveedorModeracion";
import { useBandeja } from "@/componentes/panel/ProveedorBandeja";
import type { RolUsuario, Usuario } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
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
  const pendientes = publicaciones.filter(
    (p) => p.estado === "pending_approval" && !p.enPapelera,
  ).length;
  const { abiertos: casosAbiertos } = useModeracion();

  // Solo se muestran las pantallas de administración que esta persona puede usar.
  const menuAdmin = menuAdminPara(usuario);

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

  return (
    <aside
      className={`sidebar ${abierta ? "open" : ""} ${colapsado ? "colapsado" : ""}`.trim()}
      id="barra-lateral"
    >
      <div className="sidebar-head">
        <Marca />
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
        {MENU_GENERAL.map(elemento)}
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
      <div className="solo-expandido">
        <Preferencias variante="completo" />
      </div>
      <div className="userbox">
        <div className="avatar" aria-hidden="true">
          {usuario.nombre.charAt(0).toUpperCase()}
        </div>
        <div className="solo-expandido">
          <div style={{ fontWeight: 600 }}>{usuario.nombre}</div>
          <div className="muted small">{t(ETIQUETA_ROL[usuario.rol])}</div>
        </div>
      </div>
      <div className="solo-expandido">
        <Boton pequeno onClick={onCerrarSesion} style={{ marginTop: 10 }}>
          {t("logout")}
        </Boton>
      </div>
    </aside>
  );
}
