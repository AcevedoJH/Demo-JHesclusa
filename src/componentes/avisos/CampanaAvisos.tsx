"use client";

/**
 * The notice inbox's bell: top right of the panel header.
 *
 * How it works, step by step:
 *   1. It is a BUTTON named "Notices, N unread" (for screen readers). Red is not the only signal:
 *      the number is written on it.
 *   2. Pressing it opens a list ("button that expands a panel" pattern: `aria-expanded` and `aria-controls`).
 *      Opening it marks the notices as SEEN: the number disappears and the flash stops.
 *   3. Each notice has its text, an action button (if applicable) and "Dismiss".
 *   4. Escape or clicking outside closes it and returns focus to the button.
 *
 * The bell's flash is short (decided by the provider) and with "reduce motion" there is no animation.
 */
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useAvisosPanel } from "@/componentes/avisos/ProveedorAvisos";
import { useDatos } from "@/datos/fuente";
import { IconoAviso, IconoCampana, IconoCerrar } from "@/componentes/ui/Iconos";
import { TextoNegrita } from "@/componentes/ui/TextoNegrita";
import { usePreferencias } from "@/i18n/proveedor";
import { minutosCaido, presentar } from "@/lib/avisos";
import { formatearFechaHora } from "@/lib/zonaHoraria";
import { ABRIR_AVISOS } from "@/componentes/servidores/AlertaServidorCaido";

export function CampanaAvisos() {
  const { t, idioma } = usePreferencias();
  const { avisos, sinVer, destello, esNuevo, marcarVistos, descartar } = useAvisosPanel();
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const idPanel = useId();
  const datos = useDatos();
  // Does it have the server-down email enabled? (`null` = not known yet). Queried when opening the inbox.
  const [avisosCuenta, setAvisosCuenta] = useState<{
    activo: boolean;
    servidores: string[] | null;
  } | null>(null);
  useEffect(() => {
    if (!abierto) return;
    let activo = true;
    datos.ajustes
      .obtener()
      .then(
        (a) =>
          activo &&
          setAvisosCuenta({
            activo: a.avisos.correoServidorCaido,
            servidores: a.avisos.correoServidorCaidoServidores,
          }),
      )
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [abierto, datos]);
  const panel = useRef<HTMLDivElement>(null);
  // Server whose alert was pressed ("What to do?"): its notice comes first in the inbox.
  const [enfocado, setEnfocado] = useState<string | null>(null);
  // Clock for "down for X" of the down servers while the inbox is open.
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!abierto) return;
    const id = setInterval(() => setAhora(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [abierto]);
  // On opening, the list starts at the top (where the emergencies are).
  useEffect(() => {
    if (abierto && panel.current) panel.current.scrollTop = 0;
  }, [abierto, enfocado]);

  function alternar() {
    if (!abierto) {
      marcarVistos();
      setAhora(Date.now());
    }
    setAbierto(!abierto);
  }

  // The "What to do?" button of a down server opens this inbox.
  useEffect(() => {
    const alAbrir = (e: Event) => {
      const id = (e as CustomEvent<{ servidorId?: string }>).detail?.servidorId;
      setEnfocado(id ?? null);
      setAhora(Date.now());
      if (!abierto) marcarVistos();
      setAbierto(true);
      boton.current?.focus();
    };
    window.addEventListener(ABRIR_AVISOS, alAbrir);
    return () => window.removeEventListener(ABRIR_AVISOS, alAbrir);
  }, [abierto, marcarVistos]);

  // Escape closes (and returns focus to the button); clicking outside also closes.
  useEffect(() => {
    if (!abierto) return;
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierto(false);
        setEnfocado(null);
        boton.current?.focus();
      }
    };
    const alPulsar = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) {
        setAbierto(false);
        setEnfocado(null);
      }
    };
    document.addEventListener("keydown", alTecla);
    document.addEventListener("pointerdown", alPulsar);
    return () => {
      document.removeEventListener("keydown", alTecla);
      document.removeEventListener("pointerdown", alPulsar);
    };
  }, [abierto]);

  // The pressed alert goes first; the rest, in the usual order (emergencies on top, latest arrival first).
  const lista = enfocado
    ? [
        ...avisos.filter((a) => a.tipo === "server_offline" && a.datos["server_id"] === enfocado),
        ...avisos.filter(
          (a) => !(a.tipo === "server_offline" && a.datos["server_id"] === enfocado),
        ),
      ]
    : avisos;
  const nombre = sinVer > 0 ? t("avBellUnread", { n: sinVer }) : t("avBell");

  return (
    <div className="campana" ref={raiz}>
      <button
        ref={boton}
        type="button"
        className="campana-btn"
        aria-label={nombre}
        aria-expanded={abierto}
        aria-controls={idPanel}
        onClick={alternar}
      >
        <IconoCampana />
        {sinVer > 0 && (
          <span className={`campana-numero${destello ? " destello" : ""}`} aria-hidden="true">
            {sinVer > 9 ? "9+" : sinVer}
          </span>
        )}
      </button>
      {/* Polite announcement for screen readers when a new notice arrives (it does not steal focus). */}
      <p className="sr-only" role="status">
        {sinVer > 0 ? t("avBellUnread", { n: sinVer }) : ""}
      </p>

      {abierto && (
        <div
          className="campana-panel"
          id={idPanel}
          ref={panel}
          role="region"
          aria-label={t("avTitle")}
        >
          <div className="campana-cab">
            <h2>{t("avTitle")}</h2>
            <button
              type="button"
              className="campana-cerrar"
              aria-label={t("close")}
              onClick={() => setAbierto(false)}
            >
              <IconoCerrar />
            </button>
          </div>
          {avisos.length === 0 ? (
            <p className="muted campana-vacio">{t("avEmpty")}</p>
          ) : (
            <ul className="campana-lista">
              {lista.map((a) => {
                const min = a.tipo === "server_offline" ? minutosCaido(a, ahora) : null;
                const p = presentar(
                  a,
                  min === null
                    ? undefined
                    : {
                        desde: formatearFechaHora(String(a.datos["since"]), idioma),
                        tiempo:
                          min < 60
                            ? t("avDownMin", { n: Math.max(1, min) })
                            : t("avDownHourMin", { h: Math.floor(min / 60), m: min % 60 }),
                      },
                );
                return (
                  <li
                    key={a.id}
                    className={`aviso-item ${a.severidad}${esNuevo(a.id) ? " nuevo" : ""}`}
                  >
                    <span className="aviso-icono" aria-hidden="true">
                      <IconoAviso />
                    </span>
                    <div>
                      <p>
                        <TextoNegrita texto={t(p.texto, p.variables)} />
                      </p>
                      {a.tipo === "server_offline" &&
                        avisosCuenta !== null &&
                        (() => {
                          // Three cases: switch off / server not chosen / server watched.
                          const elegido =
                            avisosCuenta.servidores === null ||
                            avisosCuenta.servidores.includes(String(a.datos["server_id"]));
                          const caso = !avisosCuenta.activo ? "off" : elegido ? "on" : "sel";
                          const texto = {
                            on: "avServerMailOn",
                            off: "avServerMailOff",
                            sel: "avServerMailNotSel",
                          } as const;
                          const enlace = {
                            on: "avServerPrefsOn",
                            off: "avServerPrefsOff",
                            sel: "avServerPrefsNotSel",
                          } as const;
                          return (
                            <p className="small" data-testid="aviso-caida-correo">
                              {t(texto[caso])}{" "}
                              <Link
                                href="/settings/preferences#aviso-correo-caida"
                                onClick={() => setAbierto(false)}
                              >
                                {t(enlace[caso])}
                              </Link>
                            </p>
                          );
                        })()}
                      <div className="aviso-acciones">
                        {p.accion && (
                          <Link
                            href={p.accion.ruta}
                            className="btn small"
                            onClick={() => setAbierto(false)}
                          >
                            {t(p.accion.texto)}
                          </Link>
                        )}
                        <button type="button" className="btn small" onClick={() => descartar(a.id)}>
                          {t("avDismiss")}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
