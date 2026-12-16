"use client";

/**
 * Pie de página legal: enlaces a las páginas legales, las preguntas frecuentes, «Sobre nosotros», aviso de copyright y
 * aviso de marcas ajenas (doc 10, sección 7). Aparece en el acceso y en toda la app.
 */
import Link from "next/link";
import { useTexto } from "@/i18n/proveedor";

export function PieLegal() {
  const t = useTexto();
  return (
    <footer className="site-footer" aria-label={t("footNav")}>
      <nav className="legal-links" aria-label={t("footNav")}>
        <Link href="/legal/aviso">{t("footAviso")}</Link>
        <Link href="/legal/privacidad">{t("footPriv")}</Link>
        <Link href="/legal/cookies">{t("footCookies")}</Link>
        <Link href="/legal/terminos">{t("footTerms")}</Link>
        <Link href="/legal/accesibilidad">{t("footAccess")}</Link>
        <Link href="/legal/denuncias">{t("footReports")}</Link>
        <Link href="/faq">{t("footFaq")}</Link>
        <Link href="/about">{t("footAbout")}</Link>
        <Link href="/contact">{t("footContact")}</Link>
      </nav>
      <p>{t("footCopy")}</p>
      <p>{t("footMarks")}</p>
    </footer>
  );
}
