"use client";

/**
 * Pantallas de los DOS enlaces del cambio de correo (BE-2, doc 20 §3.4):
 *   - /confirm-email-change?t=…  (llega al correo NUEVO)  → confirma el cambio.
 *   - /revert-email-change?t=…   (llega al correo ANTIGUO) → lo deshace durante 7 días.
 * Como en la verificación, el token se lee UNA vez, se QUITA de la barra de direcciones y se gasta contra el servidor,
 * que da un único resultado: bien, o «no vale» (desconocido, caducado o ya usado: no se distingue).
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

export function EnlaceCambioCorreo({ modo }: { modo: "confirmar" | "revertir" | "recuperacion" }) {
  const t = useTexto();
  const datos = useDatos();
  const parametros = useSearchParams();
  const [token] = useState<string | null>(() => parametros.get("t"));
  const [estado, setEstado] = useState<Estado>(token ? "comprobando" : "mal");
  // En desarrollo React ejecuta los efectos dos veces: el enlace es de un solo uso, así que se gasta una sola.
  const enviado = useRef(false);
  const ruta =
    modo === "confirmar"
      ? "/confirm-email-change"
      : modo === "recuperacion"
        ? "/confirm-recovery-email"
        : "/revert-email-change";

  useEffect(() => {
    if (!token || enviado.current) return;
    enviado.current = true;
    window.history.replaceState(null, "", ruta);
    const gastar =
      modo === "confirmar"
        ? datos.acceso.confirmarCambioCorreo
        : modo === "recuperacion"
          ? datos.acceso.confirmarCorreoRecuperacion
          : datos.acceso.revertirCambioCorreo;
    gastar(token).then(
      (ok) => setEstado(ok ? "ok" : "mal"),
      (error) => setEstado({ error }),
    );
  }, [token, datos, modo, ruta]);

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login">
        <Marca enlace />
        <h1 className="login-titulo">
          {t(
            modo === "revertir"
              ? "ecRevTitle"
              : modo === "recuperacion"
                ? "recConfTitle"
                : "ecConfTitle",
          )}
        </h1>
        <div role="status" aria-live="polite">
          {estado === "comprobando" && <p className="muted">{t("verChecking")}</p>}
          {estado === "ok" && (
            <Alerta tipo="ok">
              {t(
                modo === "revertir"
                  ? "ecRevOk"
                  : modo === "recuperacion"
                    ? "recConfOk"
                    : "ecConfOk",
              )}
            </Alerta>
          )}
          {estado === "mal" && (
            <Alerta tipo="err">
              {t(
                modo === "revertir"
                  ? "ecRevBad"
                  : modo === "recuperacion"
                    ? "recConfBad"
                    : "ecConfBad",
              )}
            </Alerta>
          )}
          {typeof estado === "object" && (
            <Alerta tipo="err">{t(claveDeError(estado.error))}</Alerta>
          )}
        </div>
        {estado !== "comprobando" && (
          <p className="small" style={{ marginTop: 12 }}>
            {modo === "revertir" && estado === "ok" && (
              <>
                <Link href="/forgot-password">{t("forgotLink")}</Link>
                {" · "}
              </>
            )}
            <Link href="/login">{t("verGoLogin")}</Link>
          </p>
        )}
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
