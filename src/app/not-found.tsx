"use client";

/**
 * Página 404 propia (dirección que no existe o que ha cambiado): con la cabecera y el pie del sitio y enlaces a las
 * zonas principales, para que quien llega desde un enlace roto no se quede sin salida.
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
