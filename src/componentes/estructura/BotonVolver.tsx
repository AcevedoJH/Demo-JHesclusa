"use client";

/**
 * "Back to JHesclusa" button for public pages (contact, FAQ, reports,
 * legal): it leads to the inbox if a session is open and to the home page if not (not to sign-in: whoever
 * arrives from a public link need not want to sign in).
 */
import Link from "next/link";
import { IconoVolver } from "@/componentes/ui/Iconos";
import { useSesion } from "@/datos/sesion";
import { useTexto } from "@/i18n/proveedor";

export function BotonVolver() {
  const t = useTexto();
  const { sesion } = useSesion();
  return (
    <Link className="btn" href={sesion.estado === "autenticado" ? "/inbox" : "/"}>
      <span className="icono-inline">
        <IconoVolver />
      </span>
      {t("backToApp")}
    </Link>
  );
}
