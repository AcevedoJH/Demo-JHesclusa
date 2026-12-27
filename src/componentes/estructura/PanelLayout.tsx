"use client";

/**
 * Frame of all panel screens (those that require a session): sidebar, header with
 * the title and time zone, content and legal footer.
 *
 * Accessibility details:
 *  - "Skip to content" link for keyboard navigation.
 *  - The mobile menu button indicates whether the menu is open (aria-expanded) and closes with Escape
 *    or on changing screen; also on pressing the background scrim or the drawer's own X.
 */
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { IconoCerrar, IconoMenu } from "@/componentes/ui/Iconos";
import { CampanaAvisos } from "@/componentes/avisos/CampanaAvisos";
import { ProveedorAvisos } from "@/componentes/avisos/ProveedorAvisos";
import { BarraLateral } from "@/componentes/estructura/BarraLateral";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { elementoDeRuta, rutaPermitida } from "@/componentes/estructura/navegacion";
import { ProveedorModeracion } from "@/componentes/administracion/ProveedorModeracion";
import { ProveedorBandeja } from "@/componentes/panel/ProveedorBandeja";
import { ProveedorSecciones } from "@/componentes/panel/ProveedorSecciones";
import { RecorridoGuiado } from "@/componentes/panel/RecorridoGuiado";
import { useSesion } from "@/datos/sesion";
import { cumple } from "@/lib/permisos";
import { CLAVE_MENU, guardarAlmacen, leerAlmacen } from "@/lib/preferencias";
import { useTexto } from "@/i18n/proveedor";
import { AvisoPausaGeneral } from "./AvisoPausaGeneral";
import { SincronizarAspecto } from "./SincronizarAspecto";
import { CierrePorInactividad } from "./CierrePorInactividad";
import { fijarPausaGeneral } from "@/lib/pausaGeneral";
import { fijarInactividad } from "@/lib/inactividad";
import { fijarPreferenciasHora, zonaActual, ZONA } from "@/lib/zonaHoraria";
import { useVersionHora } from "@/componentes/panel/useZonaHoraria";
import { useDatos } from "@/datos/fuente";

export function PanelLayout({ children }: { children: ReactNode }) {
  const t = useTexto();
  const router = useRouter();
  const ruta = usePathname();
  const { sesion, cerrar } = useSesion();
  const datosFuente = useDatos();
  // The person's time zone and time format: loaded on entering and, if they change, the screen is repainted.
  const versionHora = useVersionHora();
  const autenticada = sesion.estado === "autenticado";
  useEffect(() => {
    if (!autenticada) return;
    let activo = true;
    datosFuente.ajustes
      .obtener()
      .then((a) => {
        if (!activo) return;
        fijarPreferenciasHora(a.pantalla.zonaHoraria, a.pantalla.formatoHora);
        fijarInactividad(a.seguridad.cierreInactividadMin);
        fijarPausaGeneral(a.pausa);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
      fijarPreferenciasHora(ZONA, "auto");
      fijarInactividad(null);
      fijarPausaGeneral({ activa: false, hasta: null });
    };
  }, [autenticada, datosFuente]);
  // It stores ON WHICH screen the menu was opened: so it closes by itself on navigating, without effects.
  const [menuAbiertoEn, setMenuAbiertoEn] = useState<string | null>(null);
  const menuAbierto = menuAbiertoEn === ruta;
  // Collapsed sidebar (icons only). It is remembered between visits; by default, fixed and open.
  const [colapsado, setColapsado] = useState(() => leerAlmacen(CLAVE_MENU) === "collapsed");
  function alternarColapso() {
    const siguiente = !colapsado;
    setColapsado(siguiente);
    guardarAlmacen(CLAVE_MENU, siguiente ? "collapsed" : "fixed");
  }

  // Can this person see this screen? If not, NOTHING of it is painted (not even its title): for whoever
  // has no permission, the administration screens do not exist.
  const permitida = sesion.estado === "autenticado" && rutaPermitida(sesion.usuario, ruta);
  const elemento = elementoDeRuta(ruta);
  const titulo = permitida && elemento ? t(elemento.titulo) : "";

  // No session → to sign-in. Without the permission the administration screen asks for → to the inbox.
  useEffect(() => {
    if (sesion.estado === "anonimo") router.replace("/login");
    else if (sesion.estado === "autenticado" && !rutaPermitida(sesion.usuario, ruta))
      router.replace("/inbox");
  }, [sesion, ruta, router]);

  // The browser tab's title follows the current screen.
  useEffect(() => {
    document.title = titulo ? `${titulo} · JHesclusa` : "JHesclusa";
  }, [titulo]);

  // The header (menu + title) stays pinned at the top on mobile and tablet; its height is used by the bars that
  // stick right below (e.g. the inbox's publication selector) via --topbar-h.
  const cabecera = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = cabecera.current;
    if (!el) return;
    const medir = () =>
      document.documentElement.style.setProperty("--topbar-h", `${el.offsetHeight}px`);
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(medir);
    o.observe(el);
    return () => o.disconnect();
  }, [permitida]);

  // Escape closes the mobile menu.
  useEffect(() => {
    if (!menuAbierto) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuAbiertoEn(null);
    };
    document.addEventListener("keydown", alPulsar);
    return () => document.removeEventListener("keydown", alPulsar);
  }, [menuAbierto]);

  // While the session is read (or redirected) the panel is not painted, and the screen of a route without
  // permission is not even mounted (so it does not request data that is not theirs).
  if (sesion.estado !== "autenticado" || !permitida) {
    return (
      <main className="login-wrap">
        <p className="muted" role="status">
          {t("cargando")}
        </p>
      </main>
    );
  }

  async function salir() {
    await cerrar();
    router.replace("/login");
  }

  return (
    <ProveedorSecciones>
      <ProveedorBandeja>
        <ProveedorAvisos>
          <ProveedorModeracion activo={cumple(sesion.usuario, "moderation_view")}>
            <a className="skip-link" href="#contenido">
              {t("skipLink")}
            </a>
            <div className={`app ${colapsado ? "menu-colapsado" : ""}`.trim()}>
              <BarraLateral
                abierta={menuAbierto}
                colapsado={colapsado}
                onAlternarColapso={alternarColapso}
                usuario={sesion.usuario}
                onCerrarSesion={salir}
                onCerrarMenu={() => setMenuAbiertoEn(null)}
              />
              {/* Dark scrim behind the drawer (mobile only): clicking outside the panel closes it. */}
              {menuAbierto && (
                <div
                  className="menu-velo"
                  aria-hidden="true"
                  onClick={() => setMenuAbiertoEn(null)}
                />
              )}
              <main className="main" id="contenido" tabIndex={-1}>
                <div className="topbar" ref={cabecera}>
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <Boton
                      pequeno
                      className="menu-btn"
                      aria-label={t(menuAbierto ? "closeMenu" : "openMenu")}
                      aria-expanded={menuAbierto}
                      aria-controls="barra-lateral"
                      onClick={() => setMenuAbiertoEn(menuAbierto ? null : ruta)}
                    >
                      {/* The hamburger turns into an X while the menu is open. */}
                      {menuAbierto ? <IconoCerrar /> : <IconoMenu />}
                    </Boton>
                    <h1>{titulo}</h1>
                  </div>
                  <div className="topbar-derecha">
                    <span className="muted small">
                      {t("tz")} <b>{zonaActual()}</b>
                    </span>
                    {/* Notice inbox: it replaces the yellow banners. */}
                    <CampanaAvisos />
                  </div>
                </div>
                <SincronizarAspecto />
                <CierrePorInactividad />
                <AvisoPausaGeneral />
                <Fragment key={versionHora}>{children}</Fragment>
                <PieLegal />
              </main>
              <RecorridoGuiado />
            </div>
          </ProveedorModeracion>
        </ProveedorAvisos>
      </ProveedorBandeja>
    </ProveedorSecciones>
  );
}
