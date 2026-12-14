"use client";

/**
 * Guardia de seguridad para acciones delicadas: solo muestra su contenido (`children`) si la cuenta
 * tiene la verificación en dos pasos (2FA); si no, explica el motivo y enlaza a «Mi cuenta y
 * privacidad» para activarla (doc 20 §3.5). Se usa al añadir un servidor externo y al crear un token
 * de gateway. Se comprueba al montarse (los Modal montan su contenido al abrirse). El servidor real
 * lo vuelve a exigir (`sin_2fa`): esto solo evita que la persona rellene un formulario inútil.
 */
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { useDatos } from "@/datos/fuente";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";

interface Props {
  /** Texto que explica por qué hace falta el 2FA en esta acción. */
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
          // El código por correo es un factor más débil: no vale para las acciones sensibles.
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
        {/* Al ir a «Mi cuenta» se cierra la ventana: si no, al volver seguiría abierta. */}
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
