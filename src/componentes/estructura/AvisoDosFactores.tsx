"use client";

/**
 * Alerta del panel que RECOMIENDA activar la verificación en dos pasos (2FA) a quien aún no la
 * tiene (doc 20 §3.5). No bloquea nada: solo avisa «por seguridad». Se oculta en la propia pantalla
 * de «Ajustes → Mi cuenta» (donde se activa) y cuando la persona ya la tiene.
 * La única exigencia real es añadir un servidor externo (ver ModalAnadirServidor).
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useDatos } from "@/datos/fuente";
import { useTexto } from "@/i18n/proveedor";

export function AvisoDosFactores() {
  const t = useTexto();
  const datos = useDatos();
  const ruta = usePathname();
  // null = aún no se sabe (no se muestra nada hasta confirmarlo, para no parpadear).
  const [tiene, setTiene] = useState<boolean | null>(null);

  // Se vuelve a comprobar al cambiar de pantalla: así desaparece solo tras activarlo en «Mi cuenta».
  useEffect(() => {
    let activo = true;
    datos.cuenta
      .obtener()
      .then((c) => activo && setTiene(c.dosFactores))
      .catch(() => activo && setTiene(null));
    return () => {
      activo = false;
    };
  }, [datos, ruta]);

  if (tiene !== false || ruta.startsWith("/settings/account")) return null;
  return (
    <Alerta tipo="warn" className="aviso-2fa">
      {t("rec2fa")} <Link href="/settings/account">{t("rec2faLink")}</Link>
    </Alerta>
  );
}
