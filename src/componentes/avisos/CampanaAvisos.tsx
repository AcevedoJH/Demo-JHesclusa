"use client";

/**
 * La campana del buzón de avisos (BE-9, ADR-032): arriba a la derecha de la cabecera del panel.
 *
 * Cómo funciona, paso a paso:
 *   1. Es un BOTÓN con nombre «Avisos, N sin leer» (para lectores de pantalla). El rojo no es la única señal:
 *      lleva el número escrito.
 *   2. Al pulsarlo se abre una lista (patrón «botón que despliega un panel»: `aria-expanded` y `aria-controls`).
 *      Abrirla marca los avisos como VISTOS: el número desaparece y el destello se para.
 *   3. Cada aviso tiene su texto, un botón de acción (si procede) y «Descartar».
 *   4. Escape o pulsar fuera la cierran y devuelven el foco al botón.
 *
 * El destello de la campana es corto (lo decide el proveedor) y con «reducir movimiento» no hay animación.
 */
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useAvisosPanel } from "@/componentes/avisos/ProveedorAvisos";
import { IconoAviso, IconoCampana, IconoCerrar } from "@/componentes/ui/Iconos";
import { TextoNegrita } from "@/componentes/ui/TextoNegrita";
import { usePreferencias } from "@/i18n/proveedor";
import { presentar } from "@/lib/avisos";

export function CampanaAvisos() {
  const { t } = usePreferencias();
  const { avisos, sinVer, destello, esNuevo, marcarVistos, descartar } = useAvisosPanel();
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const idPanel = useId();

  function alternar() {
    if (!abierto) marcarVistos();
    setAbierto(!abierto);
  }

  // Escape cierra (y devuelve el foco al botón); pulsar fuera también cierra.
  useEffect(() => {
    if (!abierto) return;
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierto(false);
        boton.current?.focus();
      }
    };
    const alPulsar = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("keydown", alTecla);
    document.addEventListener("pointerdown", alPulsar);
    return () => {
      document.removeEventListener("keydown", alTecla);
      document.removeEventListener("pointerdown", alPulsar);
    };
  }, [abierto]);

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
      {/* Anuncio cortés para lectores de pantalla cuando llega un aviso nuevo (no roba el foco). */}
      <p className="sr-only" role="status">
        {sinVer > 0 ? t("avBellUnread", { n: sinVer }) : ""}
      </p>

      {abierto && (
        <div className="campana-panel" id={idPanel} role="region" aria-label={t("avTitle")}>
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
              {avisos.map((a) => {
                const p = presentar(a);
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
