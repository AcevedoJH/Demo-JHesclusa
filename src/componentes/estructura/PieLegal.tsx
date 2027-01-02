"use client";

/**
 * Legal footer: links to the legal pages, frequently asked questions, "About us", copyright notice and
 * notice about third-party trademarks. It appears on sign-in and throughout the app.
 */
import Link from "next/link";
import { useTexto } from "@/i18n/proveedor";
import { useAnioActual } from "@/lib/anioActual";

export function PieLegal() {
  const t = useTexto();
  const anio = useAnioActual();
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
      <p>{t("footCopy", { anio })}</p>
      <p>{t("footMarks")}</p>
    </footer>
  );
}
