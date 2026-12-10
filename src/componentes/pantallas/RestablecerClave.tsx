"use client";

/**
 * Pantalla «ELEGIR CONTRASEÑA NUEVA» (BE-14). Se llega desde el enlace del correo: /reset-password?t=<token>.
 * Como en la verificación y el registro, el token se lee UNA vez y se QUITA de la barra de direcciones (no queda en el
 * historial ni se filtra en un «Referer»). El enlace se gasta al guardar, no al abrir la página.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { useDatos } from "@/datos/fuente";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";

const MINIMO = 12;

export function RestablecerClave() {
  const t = useTexto();
  const datos = useDatos();
  const parametros = useSearchParams();
  const [token] = useState<string | null>(() => parametros.get("t"));
  const [clave, setClave] = useState("");
  const [clave2, setClave2] = useState("");
  // Por defecto desmarcada: se cierran todas las sesiones abiertas de la cuenta.
  const [mantener, setMantener] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<"ok" | "mal" | null>(token ? null : "mal");
  const [error, setError] = useState<ClaveTexto | null>(null);

  useEffect(() => {
    if (token) window.history.replaceState(null, "", "/reset-password");
  }, [token]);

  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    if (!token) return;
    setError(null);
    if (clave.length < MINIMO || clave.length > 128 || clave !== clave2) {
      setError("resetErrFields");
      return;
    }
    setEnviando(true);
    try {
      setResultado((await datos.acceso.restablecerClave(token, clave, mantener)) ? "ok" : "mal");
    } catch (err) {
      setError(claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login">
        <Marca enlace />
        <h1 className="login-titulo">{t("resetTitle")}</h1>
        {resultado === null ? (
          <form onSubmit={alEnviar} noValidate>
            {error && <Alerta tipo="err">{t(error)}</Alerta>}
            <div className="form">
              <Campo
                etiqueta={t("pwNew")}
                type="password"
                autoComplete="new-password"
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                ayuda={t("regPwHint")}
              />
              <Campo
                etiqueta={t("regPw2")}
                type="password"
                autoComplete="new-password"
                value={clave2}
                onChange={(e) => setClave2(e.target.value)}
              />
              <Casilla checked={mantener} onChange={(e) => setMantener(e.target.checked)}>
                {t("pwKeep")}
              </Casilla>
              <p className="muted small">{t("pwKeepHint")}</p>
              <Boton variante="primary" type="submit" disabled={enviando}>
                {t("resetSave")}
              </Boton>
            </div>
          </form>
        ) : (
          <div role="status" aria-live="polite">
            <Alerta tipo={resultado === "ok" ? "ok" : "err"}>
              {t(
                resultado === "ok"
                  ? mantener
                    ? "resetOkKeep"
                    : "resetOk"
                  : token
                    ? "resetBad"
                    : "resetNoToken",
              )}
            </Alerta>
          </div>
        )}
        <p className="small" style={{ marginTop: 12 }}>
          {resultado === "mal" ? (
            <>
              <Link href="/forgot-password">{t("forgotLink")}</Link>
              {" · "}
            </>
          ) : null}
          <Link href="/login">{t("verGoLogin")}</Link>
        </p>
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
