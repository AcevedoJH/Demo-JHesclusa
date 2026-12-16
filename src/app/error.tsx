"use client";

/**
 * Pantalla de error inesperado (la muestra Next.js si algo falla al pintar una página).
 * No enseña detalles técnicos al usuario; ofrece reintentar.
 */
import { Boton } from "@/componentes/ui/Boton";
import { SalidasPublicas } from "@/componentes/estructura/SalidasPublicas";
import { PantallaMensaje } from "@/componentes/estructura/PantallaMensaje";
import { useTexto } from "@/i18n/proveedor";

export default function ErrorInesperado({ reset }: { error: Error; reset: () => void }) {
  const t = useTexto();
  return (
    <PantallaMensaje
      titulo={t("errTitle")}
      texto={t("errText")}
      acciones={
        <>
          <Boton variante="primary" onClick={reset}>
            {t("errRetry")}
          </Boton>
          <SalidasPublicas />
        </>
      }
    />
  );
}
