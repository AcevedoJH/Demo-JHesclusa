"use client";

/** Página pública de preguntas frecuentes (`/faq`): se ve sin cuenta y enlaza al contacto. */
import Link from "next/link";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { BotonVolver } from "@/componentes/estructura/BotonVolver";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { PreguntasFrecuentes } from "@/componentes/estructura/PreguntasFrecuentes";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { useTexto } from "@/i18n/proveedor";

export function PaginaFaq() {
  const t = useTexto();
  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login legal">
        <Marca />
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
      <PieLegal />
    </main>
  );
}
