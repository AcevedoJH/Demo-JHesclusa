"use client";

/**
 * Exits so nobody is left lost: a list of links to the main areas (home, panel or sign-in,
 * documentation, "About us", frequently asked questions and contact). Used by the 404 page and the error screen.
 */
import Link from "next/link";
import { ETIQUETAS_CABECERA as E } from "@/contenido/sitio";
import { useSesion } from "@/datos/sesion";
import { usePreferencias } from "@/i18n/proveedor";

export function SalidasPublicas() {
  const { idioma, t } = usePreferencias();
  const { sesion } = useSesion();
  const autenticado = sesion.estado === "autenticado";
  const enlaces: { href: string; texto: string }[] = [
    { href: "/", texto: E.volverInicio[idioma] },
    autenticado
      ? { href: "/inbox", texto: E.irAlPanel[idioma] }
      : { href: "/login", texto: E.entrar[idioma] },
    { href: "/docs", texto: E.documentacion[idioma] },
    { href: "/about", texto: E.sobre[idioma] },
    { href: "/faq", texto: t("footFaq") },
    { href: "/contact", texto: t("footContact") },
  ];
  return (
    <nav aria-label={t("nfHelp")}>
      <p>{t("nfHelp")}</p>
      <ul>
        {enlaces.map((e) => (
          <li key={e.href}>
            <Link href={e.href}>{e.texto}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
