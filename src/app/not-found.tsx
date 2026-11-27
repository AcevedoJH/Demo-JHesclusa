"use client";

/** Página 404 (dirección que no existe). */
import Link from "next/link";
import { PantallaMensaje } from "@/componentes/estructura/PantallaMensaje";
import { useTexto } from "@/i18n/proveedor";

export default function NoEncontrada() {
  const t = useTexto();
  return (
    <PantallaMensaje
      titulo={t("nfTitle")}
      texto={t("nfText")}
      acciones={<Link href="/login">{t("regBack")}</Link>}
    />
  );
}
