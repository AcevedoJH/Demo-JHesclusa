"use client";

/**
 * Botones para entrar con la cuenta de otro proveedor (Google, Microsoft o GitHub) y el aviso
 * legal que los acompaña (doc 20 §3.2 bis y doc 10). Apple queda fuera por ahora: exige una
 * cuenta de pago y el proyecto es de coste cero (ADR-026).
 *
 * De momento es SOLO INTERFAZ: al pulsar un botón se muestra un aviso. Cuando exista el backend,
 * cada botón llevará a la ruta de acceso del proveedor (Better Auth); solo cambia el onClick.
 */
import Link from "next/link";
import { Boton } from "@/componentes/ui/Boton";
import { useAviso } from "@/componentes/ui/Avisos";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";

/** Proveedores disponibles y el texto de su botón (el orden es el de la pantalla). */
const PROVEEDORES: readonly { id: string; texto: ClaveTexto }[] = [
  { id: "google", texto: "socialGoogle" },
  { id: "microsoft", texto: "socialMicrosoft" },
  { id: "github", texto: "socialGithub" },
];

export function AccesoSocial() {
  const t = useTexto();
  const avisar = useAviso();
  return (
    <section className="acceso-social" aria-labelledby="acceso-social-titulo">
      {/* Separador visual con el texto «o continúa con». */}
      <p id="acceso-social-titulo" className="acceso-social-o muted small">
        <span>{t("socialOr")}</span>
      </p>
      <div className="acceso-social-botones">
        {PROVEEDORES.map((p) => (
          <Boton key={p.id} data-proveedor={p.id} onClick={() => avisar(t("socialSoon"))}>
            {t(p.texto)}
          </Boton>
        ))}
      </div>
      {/* Lo que se acepta y los datos que se reciben: debe verse ANTES de pulsar. */}
      <p className="muted small acceso-social-legal">
        {t("socialLegalA")}
        <Link href="/legal/terminos" target="_blank">
          {t("footTerms")}
        </Link>
        {t("socialLegalB")}
        <Link href="/legal/privacidad" target="_blank">
          {t("footPriv")}
        </Link>
        {t("socialLegalC")}
      </p>
    </section>
  );
}
