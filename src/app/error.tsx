"use client";

/**
 * Unexpected-error screen (shown by Next.js if something fails while painting a page).
 * It shows no technical details to the user; it offers to retry.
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
