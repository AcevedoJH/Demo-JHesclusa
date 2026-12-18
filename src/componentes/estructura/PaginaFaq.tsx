"use client";

/** Public frequently-asked-questions page (`/faq`): seen without an account and links to contact. */
import Link from "next/link";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { BotonVolver } from "@/componentes/estructura/BotonVolver";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { PreguntasFrecuentes } from "@/componentes/estructura/PreguntasFrecuentes";
import { useTexto } from "@/i18n/proveedor";

export function PaginaFaq() {
  const t = useTexto();
  return (
    <MarcoPublico>
      <Tarjeta relleno className="legal">
        <h1>{t("faqTitle")}</h1>
        <p className="muted">{t("faqIntro")}</p>
        <PreguntasFrecuentes nivel={2} />
        <p className="small" style={{ marginTop: 16 }}>
          {t("helpContactCta")} <Link href="/contact">{t("helpContactLink")}</Link>
        </p>
        <p style={{ marginTop: 12 }}>
          <BotonVolver />
        </p>
      </Tarjeta>
    </MarcoPublico>
  );
}
