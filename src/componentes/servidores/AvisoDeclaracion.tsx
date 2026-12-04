"use client";

/**
 * El aviso de seguridad y la casilla de la DECLARACIÓN DE CONFIANZA (doc 12 §3), con el texto versionado de
 * `src/contenido/declaracionConfianza.ts`. Lo comparten el alta de un servidor externo y su reconfirmación: así
 * se firma SIEMPRE el mismo texto, en el idioma en que se está viendo.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { Alerta } from "@/componentes/ui/Alerta";
import { Casilla } from "@/componentes/ui/Casilla";
import { textoDeclaracion } from "@/contenido/declaracionConfianza";
import { usePreferencias } from "@/i18n/proveedor";

interface Props {
  /** Dominio al que se conecta (se muestra destacado, en el aviso y en la casilla). */
  host: string;
  acepta: boolean;
  onCambioAcepta: (acepta: boolean) => void;
  /** Contenido extra dentro del aviso, antes de «Se conectará a». */
  children?: ReactNode;
}

export function AvisoDeclaracion({ host, acepta, onCambioAcepta, children }: Props) {
  const { idioma, t } = usePreferencias();
  const decl = textoDeclaracion(idioma);
  return (
    <>
      <Alerta tipo="warn" style={{ margin: 0 }}>
        <b>{decl?.titulo}</b>
        <ul style={{ margin: "6px 0 0 18px", padding: 0 }}>
          {decl?.puntos.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        {children}
        <p className="small" style={{ margin: "8px 0 0" }}>
          {decl?.donde} <b className="mono">{host || "—"}</b>
        </p>
        <p className="small" style={{ margin: "6px 0 0" }}>
          {decl?.registro}
        </p>
        {/* Navegación, no parte del texto firmado: se abre en otra pestaña para no perder el formulario. */}
        <p className="small" style={{ margin: "6px 0 0" }}>
          {t("decMore")}{" "}
          <Link href="/legal/terminos" target="_blank">
            {t("footTerms")}
          </Link>
          {" · "}
          <Link href="/legal/privacidad" target="_blank">
            {t("footPriv")}
          </Link>
        </p>
      </Alerta>
      <Casilla checked={acepta} onChange={(e) => onCambioAcepta(e.target.checked)}>
        {decl?.casilla} <b className="mono">{host || "—"}</b>
      </Casilla>
    </>
  );
}
