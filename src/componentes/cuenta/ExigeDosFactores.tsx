"use client";

/**
 * Security guard for sensitive actions: it only shows its content (`children`) if the account
 * has two-step verification (2FA); otherwise it explains why and links to "My account and
 * privacy" to enable it. It is used when adding an external server and when creating a gateway
 * token. It is checked on mounting (Modals mount their content when opened). The real server
 * requires it again (`sin_2fa`): this only prevents the person filling in a useless form.
 */
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { useDatos } from "@/datos/fuente";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";

interface Props {
  /** Text explaining why 2FA is needed in this action. */
  motivo: ClaveTexto;
  onCerrar: () => void;
  children: ReactNode;
}

export function ExigeDosFactores({ motivo, onCerrar, children }: Props) {
  const t = useTexto();
  const datos = useDatos();
  const [estado, setEstado] = useState<"cargando" | "si" | "no" | "correo" | "error">("cargando");
  useEffect(() => {
    let activo = true;
    datos.cuenta
      .obtener()
      .then(
        (c) =>
          activo &&
          // The email code is a weaker factor: it is not valid for sensitive actions.
          setEstado(!c.dosFactores ? "no" : c.metodoDosFactores === "email" ? "correo" : "si"),
      )
      .catch(() => activo && setEstado("error"));
    return () => {
      activo = false;
    };
  }, [datos]);

  if (estado === "si") return <>{children}</>;
  if (estado === "cargando")
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  if (estado === "error") return <Alerta tipo="err">{t("errLoad")}</Alerta>;
  return (
    <>
      <Alerta tipo="warn">
        {t(estado === "correo" ? "need2faApp" : motivo)}{" "}
        {/* Going to "My account" closes the window: otherwise, on returning, it would still be open. */}
        <Link href="/settings/account" onClick={onCerrar}>
          {t("need2faLink")}
        </Link>
      </Alerta>
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton onClick={onCerrar}>{t("cancel")}</Boton>
      </div>
    </>
  );
}
