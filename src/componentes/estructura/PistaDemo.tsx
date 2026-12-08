"use client";

/**
 * Ayuda del MODO DEMO: enlaces y códigos de prueba para recorrer el registro y la cuenta
 * suspendida con datos de ejemplo. No se muestra en producción (ver configuracion/demo.ts).
 */
import Link from "next/link";
import { MODO_DEMO } from "@/configuracion/demo";
import { INVITACION_DEMO } from "@/datos/mock/datosDemo";
import { useTexto } from "@/i18n/proveedor";

export function PistaDemo() {
  const t = useTexto();
  if (!MODO_DEMO) return null;
  return (
    <aside className="mock-only" aria-label={t("demoTitle")}>
      <b>{t("demoTitle")}</b>
      <div>
        <Link href={`/register?i=${INVITACION_DEMO.token}`}>{t("demoRegister")}</Link> ·{" "}
        {t("demoCodeLbl")} <span className="mono">{INVITACION_DEMO.codigo}</span>
      </div>
      <div>
        {t("demoSeeAs")} <Link href="/suspended?estado=suspended">{t("usrSuspended")}</Link> ·{" "}
        <Link href="/suspended?estado=blocked">{t("usrBlocked")}</Link>
      </div>
    </aside>
  );
}
