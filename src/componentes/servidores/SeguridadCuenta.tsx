"use client";

/**
 * Atajo de seguridad en «Ajustes»: la contraseña, las passkeys, el 2FA y las sesiones se gestionan
 * en «Mi cuenta y privacidad» (doc 20 §3); aquí solo se enlaza.
 */
import Link from "next/link";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useTexto } from "@/i18n/proveedor";

export function SeguridadCuenta() {
  const t = useTexto();
  return (
    <Tarjeta relleno>
      <h2>{t("secTitle")}</h2>
      <p className="muted small">{t("secDesc")}</p>
      <Link href="/account">{t("accSecSettingsLink")}</Link>
    </Tarjeta>
  );
}
