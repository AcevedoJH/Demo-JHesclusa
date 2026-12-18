"use client";

/**
 * Marco de todas las pantallas del panel (las que exigen sesión): barra lateral, cabecera con
 * el título y la zona horaria, contenido y pie legal.
 *
 * Detalles de accesibilidad:
 *  - Enlace «Saltar al contenido» para quien navega con teclado.
 *  - El botón de menú móvil indica si el menú está abierto (aria-expanded) y se cierra con Escape
 *    o al cambiar de pantalla; también al pulsar el velo de fondo o la X del propio cajón.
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
  // Zona horaria y formato de hora de la persona: se cargan al entrar y, si cambian, se repinta la pantalla.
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
  // Se guarda EN QUÉ pantalla se abrió el menú: así se cierra solo al navegar, sin efectos.
  const [menuAbiertoEn, setMenuAbiertoEn] = useState<string | null>(null);
  const menuAbierto = menuAbiertoEn === ruta;
  // Menú lateral colapsado (solo iconos). Se recuerda entre visitas; por defecto, fijo y abierto.
  const [colapsado, setColapsado] = useState(() => leerAlmacen(CLAVE_MENU) === "collapsed");
  function alternarColapso() {
    const siguiente = !colapsado;
    setColapsado(siguiente);
    guardarAlmacen(CLAVE_MENU, siguiente ? "collapsed" : "fixed");
  }

  // ¿Puede esta persona ver esta pantalla? Si no, NO se pinta nada de ella (ni su título): para quien
  // no tiene permiso, las pantallas de administración no existen (doc 20 §3.10).
  const permitida = sesion.estado === "autenticado" && rutaPermitida(sesion.usuario, ruta);
  const elemento = elementoDeRuta(ruta);
  const titulo = permitida && elemento ? t(elemento.titulo) : "";

  // Sin sesión → al acceso. Sin el permiso que pide la pantalla de administración → a la bandeja.
  useEffect(() => {
    if (sesion.estado === "anonimo") router.replace("/login");
    else if (sesion.estado === "autenticado" && !rutaPermitida(sesion.usuario, ruta))
      router.replace("/inbox");
  }, [sesion, ruta, router]);

  // El título de la pestaña del navegador sigue a la pantalla actual.
  useEffect(() => {
    document.title = titulo ? `${titulo} · JHesclusa` : "JHesclusa";
  }, [titulo]);

  // La cabecera (menú + título) queda fija arriba en móvil y tableta; su altura la usan las barras que se
  // pegan justo debajo (p. ej. el selector de publicaciones de la bandeja) mediante --topbar-h.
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

  // Escape cierra el menú móvil.
  useEffect(() => {
    if (!menuAbierto) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuAbiertoEn(null);
    };
    document.addEventListener("keydown", alPulsar);
    return () => document.removeEventListener("keydown", alPulsar);
  }, [menuAbierto]);

  // Mientras se lee la sesión (o se redirige) no se pinta el panel, y la pantalla de una ruta sin
  // permiso ni siquiera llega a montarse (así no pide datos que no le corresponden).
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
              {/* Velo oscuro tras el cajón (solo móvil): pulsar fuera del panel lo cierra. */}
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
                      {/* La hamburguesa se convierte en una X mientras el menú está abierto. */}
                      {menuAbierto ? <IconoCerrar /> : <IconoMenu />}
                    </Boton>
                    <h1>{titulo}</h1>
                  </div>
                  <div className="topbar-derecha">
                    <span className="muted small">
                      {t("tz")} <b>{zonaActual()}</b>
                    </span>
                    {/* Buzón de avisos (ADR-032): sustituye a las franjas amarillas. */}
                    <CampanaAvisos />
                  </div>
                </div>
                <SincronizarAspecto />
                <CierrePorInactividad />
                <AvisoPausaGeneral />
                <Fragment key={versionHora}>{children}</Fragment>
                <PieLegal />
              </main>
            </div>
          </ProveedorModeracion>
        </ProveedorAvisos>
      </ProveedorBandeja>
    </ProveedorSecciones>
  );
}
