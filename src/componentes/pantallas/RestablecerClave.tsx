"use client";

/**
 * "CHOOSE NEW PASSWORD" screen. It is reached from the email link: /reset-password?t=<token>.
 * As with verification and sign-up, the token is read ONCE and REMOVED from the address bar (it stays out of the
 * history and does not leak in a "Referer"). The link is spent on saving, not on opening the page.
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
import { errorDeClave } from "@/lib/validaciones";
import { AyudaClave } from "@/componentes/ui/AyudaClave";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";

export function RestablecerClave() {
  const t = useTexto();
  const datos = useDatos();
  const parametros = useSearchParams();
  const [token] = useState<string | null>(() => parametros.get("t"));
  const [clave, setClave] = useState("");
  const [clave2, setClave2] = useState("");
  // Unticked by default: all the account's open sessions are closed.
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
    // It says what fails (length first; then, that they do not match).
    const errClave = errorDeClave(clave);
    if (errClave) return setError(errClave);
    if (clave !== clave2) return setError("resetErrMatch");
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
                ayuda={<AyudaClave clave={clave} />}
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
