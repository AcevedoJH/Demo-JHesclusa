"use client";

/**
 * DEMO MODE help: links and test codes to walk through sign-up and the suspended account
 * with sample data. It is not shown in production (see configuracion/demo.ts).
 */
import Link from "next/link";
import { DEMO_PUBLICA, MODO_DEMO } from "@/configuracion/demo";
import { INVITACION_DEMO } from "@/datos/mock/datosDemo";
import { useTexto } from "@/i18n/proveedor";

export function PistaDemo() {
  const t = useTexto();
  if (!MODO_DEMO) return null;
  // Public demo: no links to other roles or account states; just what to do.
  if (DEMO_PUBLICA)
    return (
      <aside className="mock-only" aria-label={t("demoTitle")}>
        <b>{t("demoTitle")}</b>
        <div>{t("demoPrefilled")}</div>
      </aside>
    );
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
