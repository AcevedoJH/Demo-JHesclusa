"use client";

/**
 * The security notice and the checkbox of the TRUST DECLARATION, with the versioned text from
 * `src/contenido/declaracionConfianza.ts`. It is shared by registering an external server and re-confirming it: so
 * the SAME text is always signed, in the language being viewed.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { Alerta } from "@/componentes/ui/Alerta";
import { Casilla } from "@/componentes/ui/Casilla";
import { textoDeclaracion } from "@/contenido/declaracionConfianza";
import { usePreferencias } from "@/i18n/proveedor";

interface Props {
  /** Domain it connects to (shown highlighted, in the notice and in the checkbox). */
  host: string;
  acepta: boolean;
  onCambioAcepta: (acepta: boolean) => void;
  /** Extra content inside the notice, before "It will connect to". */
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
        {/* Navigation, not part of the signed text: it opens in another tab so the form is not lost. */}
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
