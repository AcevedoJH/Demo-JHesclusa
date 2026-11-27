"use client";

/**
 * Barra lateral del panel: marca, menú de navegación, preferencias (tema e idioma), datos de la
 * persona y cierre de sesión. En pantallas estrechas se muestra como un cajón (clase «open»).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Boton } from "@/componentes/ui/Boton";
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
  abierta: boolean;
  usuario: Usuario;
  onCerrarSesion: () => void;
}

export function BarraLateral({ abierta, usuario, onCerrarSesion }: Props) {
  const t = useTexto();
  const ruta = usePathname();
  const { publicaciones } = useBandeja();
  const pendientes = publicaciones.filter((p) => p.estado === "pending_approval").length;
  const { abiertos: casosAbiertos } = useModeracion();

  // Solo se muestran las pantallas de administración que esta persona puede usar.
  const menuAdmin = menuAdminPara(usuario);

  /** Un enlace del menú; marca como activo el de la pantalla actual. */
  function Elemento({ e }: { e: ElementoMenu }) {
    const activo = ruta === e.ruta || ruta.startsWith(`${e.ruta}/`);
    return (
      <Link
        href={e.ruta}
        className={activo ? "active" : ""}
        aria-current={activo ? "page" : undefined}
      >
        <span>{t(e.texto)}</span>
        {e.contador && (
          <span className="badge">{e.contador === "bandeja" ? pendientes : casosAbiertos}</span>
        )}
      </Link>
    );
  }

  return (
    <aside className={`sidebar ${abierta ? "open" : ""}`.trim()} id="barra-lateral">
      <Marca />
      <nav className="nav" aria-label={t("navigation")}>
        {MENU_GENERAL.map((e) => (
          <Elemento key={e.ruta} e={e} />
        ))}
        {menuAdmin.length > 0 && (
          <>
            <div className="muted small" style={{ padding: "10px 10px 2px" }}>
              {t("nav_admin")}
            </div>
            {menuAdmin.map((e) => (
              <Elemento key={e.ruta} e={e} />
            ))}
          </>
        )}
      </nav>
      <div className="spacer" />
      <Preferencias variante="completo" />
      <div className="userbox">
        <div className="avatar" aria-hidden="true">
          {usuario.nombre.charAt(0).toUpperCase()}
        </div>
        <div>
          <div style={{ fontWeight: 600 }}>{usuario.nombre}</div>
          <div className="muted small">{t(ETIQUETA_ROL[usuario.rol])}</div>
        </div>
      </div>
      <Boton pequeno onClick={onCerrarSesion} style={{ marginTop: 10 }}>
        {t("logout")}
      </Boton>
    </aside>
  );
}
