"use client";

/**
 * Pantalla de CONFIRMACIÓN DEL CORREO (BE-12 a4). La persona llega desde el enlace del correo:
 * /verify-email?t=<token>. Igual que en el registro, el token se lee una vez y se QUITA de la barra de
 * direcciones; después se gasta contra el servidor, que da un único resultado: bien, o «no vale»
 * (desconocido, caducado o ya usado: no se distingue).
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { useDatos } from "@/datos/fuente";
import { claveDeError } from "@/i18n/errores";
import { useTexto } from "@/i18n/proveedor";

type Estado = "comprobando" | "ok" | "mal" | { error: unknown };

export function VerificarCorreo() {
  const t = useTexto();
  const datos = useDatos();
  const parametros = useSearchParams();
  // El token se lee UNA vez (valor inicial) y se conserva aunque se quite de la dirección.
  const [token] = useState<string | null>(() => parametros.get("t"));
  const [estado, setEstado] = useState<Estado>(token ? "comprobando" : "mal");
  // En desarrollo React ejecuta los efectos dos veces: el enlace es de un solo uso, así que se gasta una sola.
  const enviado = useRef(false);

  useEffect(() => {
    if (!token || enviado.current) return;
    enviado.current = true;
    window.history.replaceState(null, "", "/verify-email");
    datos.acceso.verificarCorreo(token).then(
      (ok) => setEstado(ok ? "ok" : "mal"),
      (error) => setEstado({ error }),
    );
  }, [token, datos]);

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login">
        <Marca enlace />
        <h1 className="login-titulo">{t("verTitle")}</h1>
        <div role="status" aria-live="polite">
          {estado === "comprobando" && <p className="muted">{t("verChecking")}</p>}
          {estado === "ok" && <Alerta tipo="ok">{t("verOk")}</Alerta>}
          {estado === "mal" && <Alerta tipo="err">{t("verBad")}</Alerta>}
          {typeof estado === "object" && (
            <Alerta tipo="err">{t(claveDeError(estado.error))}</Alerta>
          )}
        </div>
        {estado !== "comprobando" && (
          <p className="small" style={{ marginTop: 12 }}>
            <Link href="/login">{t("verGoLogin")}</Link>
          </p>
        )}
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
