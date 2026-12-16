"use client";

/**
 * Botón «Volver a JHesclusa» para las páginas públicas (contacto, preguntas frecuentes, denuncias,
 * legales): lleva a la bandeja si hay una sesión abierta y a la portada si no (no al acceso: quien
 * llega desde un enlace público no tiene por qué querer iniciar sesión).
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
