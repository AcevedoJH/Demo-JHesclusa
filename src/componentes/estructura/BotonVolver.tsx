"use client";

/**
 * Botón «Volver a JAHesclusa» para las páginas públicas (contacto, preguntas frecuentes, denuncias,
 * legales): lleva a la bandeja si hay una sesión abierta y al acceso si no.
 */
import Link from "next/link";
import { useSesion } from "@/datos/sesion";
import { useTexto } from "@/i18n/proveedor";

export function BotonVolver() {
  const t = useTexto();
  const { sesion } = useSesion();
  return (
    <Link className="btn" href={sesion.estado === "autenticado" ? "/inbox" : "/login"}>
      <span aria-hidden="true">← </span>
      {t("backToApp")}
    </Link>
  );
}
