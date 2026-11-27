"use client";

/**
 * Atajos de seguridad de la cuenta (cambiar contraseña, añadir passkey, cerrar otras sesiones).
 * Las acciones reales se construyen en la fase FE-5 («Mi cuenta y privacidad»); aquí solo se avisa.
 */
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useTexto } from "@/i18n/proveedor";

export function SeguridadCuenta() {
  const t = useTexto();
  const avisar = useAviso();
  const pronto = () => avisar(t("panelSoon", { fase: "FE-5" }));
  return (
    <Tarjeta relleno>
      <h2>{t("secTitle")}</h2>
      <p className="muted small">{t("secDesc")}</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Boton onClick={pronto}>{t("chgPw")}</Boton>
        <Boton onClick={pronto}>{t("addPasskey")}</Boton>
        <Boton variante="danger" onClick={pronto}>
          {t("closeSessions")}
        </Boton>
      </div>
    </Tarjeta>
  );
}
