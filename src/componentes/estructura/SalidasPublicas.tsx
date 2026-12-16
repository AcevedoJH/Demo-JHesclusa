"use client";

/**
 * Salidas para no dejar a nadie perdido: lista de enlaces a las zonas principales (portada, panel o acceso,
 * documentación, «Sobre nosotros», preguntas frecuentes y contacto). La usan la página 404 y la pantalla de error.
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
