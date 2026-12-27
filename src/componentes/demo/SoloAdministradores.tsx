"use client";

/**
 * What the public demo shows instead of EVERY administration screen. `next.config.mjs` swaps the real screens for this
 * file when building the public demo, so their code never reaches the visitor's browser. That is why it exports the
 * same names as the screens it replaces.
 */
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useTexto } from "@/i18n/proveedor";

function SoloAdministradores() {
  const t = useTexto();
  return (
    <Tarjeta relleno>
      <h2>{t("demoAdminTitle")}</h2>
      <p className="muted">{t("demoAdminText")}</p>
    </Tarjeta>
  );
}

export {
  SoloAdministradores as Denuncias,
  SoloAdministradores as Invitaciones,
  SoloAdministradores as Moderacion,
  SoloAdministradores as Usuarios,
};
