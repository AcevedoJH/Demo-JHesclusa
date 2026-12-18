"use client";

/**
 * EMAIL CONFIRMATION screen. The person arrives from the email link:
 * /verify-email?t=<token>. As in sign-up, the token is read once and REMOVED from the address
 * bar; then it is spent against the server, which gives a single result: fine, or "not valid"
 * (unknown, expired or already used: no distinction).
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
  // The token is read ONCE (initial value) and kept even if removed from the address.
  const [token] = useState<string | null>(() => parametros.get("t"));
  const [estado, setEstado] = useState<Estado>(token ? "comprobando" : "mal");
  // In development React runs effects twice: the link is single-use, so it is spent only once.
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
