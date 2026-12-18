"use client";

/**
 * Our own 404 page (an address that does not exist or has changed): with the site's header and footer and links to the
 * main areas, so whoever arrives from a broken link is not left without a way out.
 */
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { SalidasPublicas } from "@/componentes/estructura/SalidasPublicas";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { useTexto } from "@/i18n/proveedor";

export default function NoEncontrada() {
  const t = useTexto();
  return (
    <MarcoPublico>
      <Tarjeta relleno className="legal">
        <h1>{t("nfTitle")}</h1>
        <p className="muted">{t("nfText")}</p>
        <SalidasPublicas />
      </Tarjeta>
    </MarcoPublico>
  );
}
