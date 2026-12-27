"use client";

/**
 * Sign-in screen. It is the real version of the mockup: same look.
 * Sign-in is SIMULATED (no server): any email with a valid shape and a non-empty password
 * works. When the backend exists, only the data source changes (datos/mock → real API).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useAviso } from "@/componentes/ui/Avisos";
import { CUENTA_DEMO_PUBLICA, DEMO_PUBLICA } from "@/configuracion/demo";
import { destinoTrasLogin } from "@/lib/volver";
import { destinoReanudarOauth } from "@/lib/oauthRetorno";
import { AccesoSocial } from "@/componentes/estructura/AccesoSocial";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { PistaDemo } from "@/componentes/estructura/PistaDemo";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import { useSesion } from "@/datos/sesion";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { AvisoEspera } from "@/componentes/ui/AvisoEspera";
import {
  guardarBloqueo,
  leerBloqueo,
  normalizarCorreo,
  olvidarBloqueo,
  type BloqueoGuardado,
} from "@/lib/cuentaAtras";
import { CLAVE_MOTIVO_SALIDA } from "@/lib/inactividad";
import { mensajeSocial, useRetornoSocial } from "@/lib/retornoSocial";

export default function PaginaLogin() {
  const t = useTexto();
  const avisar = useAviso();
  const router = useRouter();
  const { sesion, iniciar, completarDosFactores } = useSesion();
  /**
   * Where to go after signing in. If you came from an application asking for access (ChatGPT…), that request is resumed: the
   * server then leads to `/consent`. It is an address of OUR server, so it is a full navigation.
   */
  const salirDelAcceso = useCallback(() => {
    const oauth = destinoReanudarOauth(window.location.search);
    if (oauth) window.location.assign(oauth);
    else router.push(destinoTrasLogin());
  }, [router]);
  const datos = useDatos();
  // Public demo: the sample credentials come already filled in, only the button is left to press.
  const [correo, setCorreo] = useState(DEMO_PUBLICA ? CUENTA_DEMO_PUBLICA.correo : "");
  const [clave, setClave] = useState(DEMO_PUBLICA ? CUENTA_DEMO_PUBLICA.clave : "");
  // Error message to show (null = none).
  const [error, setError] = useState<ClaveTexto | null>(null);
  // Block for too many attempts: countdown for THAT account. It survives reloading the page (sessionStorage) and
  // is only seen while the email typed is that of the blocked account: with another email, the form works normally.
  const [bloqueo, setBloqueo] = useState<BloqueoGuardado | null>(null);
  useEffect(() => {
    // It is restored AFTER hydrating (sessionStorage does not exist on the server): reading it while rendering would give
    // different HTML on server and browser. That is why changing the state from the effect is needed here.
    const guardado = leerBloqueo(Date.now());
    if (guardado) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restaurar lo guardado tras hidratar (ver arriba)
      setBloqueo(guardado);
      setCorreo(guardado.correo);
    }
  }, []);
  // If the person got here because the panel closed the session for inactivity, it is said (only once: it is cleared when read).
  useEffect(() => {
    try {
      if (sessionStorage.getItem(CLAVE_MOTIVO_SALIDA) === "idle") {
        sessionStorage.removeItem(CLAVE_MOTIVO_SALIDA);
        avisar(t("idleClosed"));
      }
    } catch {
      /* no storage */
    }
  }, [avisar, t]);
  const bloqueado = bloqueo !== null && normalizarCorreo(correo) === bloqueo.correo;
  const terminarBloqueo = useCallback(() => {
    olvidarBloqueo();
    setBloqueo(null);
  }, []);
  const [enviando, setEnviando] = useState(false);
  // If one returns from the provider without having signed in, the server leaves the reason here (`?social=`).
  const retornoSocial = mensajeSocial(useRetornoSocial());
  // Second step (2FA): the password was already correct and the app's code or a recovery one is missing.
  const [pideCodigo, setPideCodigo] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [conRecuperacion, setConRecuperacion] = useState(false);
  // Whoever chose the email code uses neither app nor recovery codes: the code is sent on signing in.
  const [porCorreo, setPorCorreo] = useState(false);

  // If a session is already open, seeing sign-in makes no sense: it goes straight to the inbox.
  useEffect(() => {
    if (sesion.estado !== "autenticado") return;
    const oauth = destinoReanudarOauth(window.location.search);
    if (oauth) window.location.assign(oauth);
    else router.replace(destinoTrasLogin());
  }, [sesion.estado, router]);

  /** Shows the reason for the failure; with "too many attempts" it says how long to wait. */
  function alFallar(err: unknown) {
    const segundos = err instanceof ErrorFuente ? err.detalle.esperarSegundos : undefined;
    if (err instanceof ErrorFuente && err.codigo === "demasiadas_peticiones") {
      if (segundos) {
        const nuevo = {
          correo: normalizarCorreo(correo),
          hasta: Date.now() + segundos * 1000,
          intentos: err.detalle.intentosFallidos ?? null,
        };
        guardarBloqueo(nuevo);
        setBloqueo(nuevo);
        setError(null);
      } else setError("loginTooMany");
    } else setError("errGeneric");
  }

  // Submission of the email and password form (first step).
  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const r = await iniciar(correo, clave);
      if (r.tipo === "ok") salirDelAcceso();
      else if (r.tipo === "dos_factores") {
        setPideCodigo(true);
        setPorCorreo(r.metodo === "email");
        if (r.metodo === "email") void datos.acceso.enviarCodigoCorreo().catch(alFallar);
      } else setError("loginError");
    } catch (err) {
      // Too many attempts (server limit): said clearly; the rest, as a general failure.
      alFallar(err);
    } finally {
      setEnviando(false);
    }
  }

  // Second step: the 6-digit code from the app or a recovery code.
  async function alEnviarCodigo(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const correcto = await completarDosFactores(
        porCorreo
          ? { codigoCorreo: codigo.trim() }
          : conRecuperacion
            ? { recuperacion: codigo.trim() }
            : { codigo: codigo.trim() },
      );
      if (correcto) salirDelAcceso();
      else setError("login2faError");
    } catch (err) {
      alFallar(err);
    } finally {
      setEnviando(false);
    }
  }

  /** Back to the first step (in case they got the account wrong). */
  function volver() {
    setPideCodigo(false);
    setCodigo("");
    setConRecuperacion(false);
    setPorCorreo(false);
    setClave("");
    setError(null);
  }

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login">
        {pideCodigo ? (
          <form onSubmit={alEnviarCodigo} noValidate>
            <Marca enlace />
            <h1 className="login-titulo">{t("login2faTitle")}</h1>
            <p className="muted small login-sub">
              {t(
                porCorreo
                  ? "login2faMailHint"
                  : conRecuperacion
                    ? "login2faRecovery"
                    : "login2faHint",
              )}
            </p>
            {bloqueado && (
              <AvisoEspera
                hasta={bloqueo.hasta}
                clave={bloqueo.intentos ? "loginLocked" : "loginLockedNoCount"}
                intentos={bloqueo.intentos}
                alTerminar={terminarBloqueo}
              />
            )}
            {error && !bloqueado && <Alerta tipo="err">{t(error)}</Alerta>}
            <div className="form">
              <Campo
                etiqueta={t(conRecuperacion ? "login2faRecovery" : "login2faCode")}
                inputMode={conRecuperacion ? "text" : "numeric"}
                autoComplete="one-time-code"
                maxLength={conRecuperacion ? 32 : 6}
                value={codigo}
                onChange={(e) =>
                  setCodigo(conRecuperacion ? e.target.value : e.target.value.replace(/\D/g, ""))
                }
              />
              <Boton
                variante="primary"
                type="submit"
                disabled={enviando || bloqueado || codigo.trim().length < (conRecuperacion ? 4 : 6)}
              >
                {t("login2faVerify")}
              </Boton>
              {porCorreo ? (
                <Boton
                  onClick={() => {
                    setError(null);
                    void datos.acceso
                      .enviarCodigoCorreo()
                      .then(() => avisar(t("login2faResent")))
                      .catch(alFallar);
                  }}
                >
                  {t("login2faResend")}
                </Boton>
              ) : (
                <Boton
                  onClick={() => {
                    setConRecuperacion(!conRecuperacion);
                    setCodigo("");
                    setError(null);
                  }}
                >
                  {t(conRecuperacion ? "login2faUseApp" : "login2faUseRecovery")}
                </Boton>
              )}
              <Boton onClick={volver}>{t("login2faBack")}</Boton>
            </div>
          </form>
        ) : (
          <form onSubmit={alEnviar} noValidate>
            <Marca enlace />
            <h1 className="login-titulo">{t("loginTitle")}</h1>
            <p className="muted small login-sub">{t("loginSub")}</p>
            {bloqueado && (
              <AvisoEspera
                hasta={bloqueo.hasta}
                clave={bloqueo.intentos ? "loginLocked" : "loginLockedNoCount"}
                intentos={bloqueo.intentos}
                alTerminar={terminarBloqueo}
              />
            )}
            {error && !bloqueado && <Alerta tipo="err">{t(error)}</Alerta>}
            {retornoSocial && !error && (
              <Alerta tipo={retornoSocial.tipo}>{t(retornoSocial.clave)}</Alerta>
            )}
            <div className="form">
              <Campo
                etiqueta={t("email")}
                type="email"
                autoComplete="username"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
              />
              <Campo
                etiqueta={t("password")}
                type="password"
                autoComplete="current-password"
                value={clave}
                onChange={(e) => setClave(e.target.value)}
              />
              <Boton variante="primary" type="submit" disabled={enviando || bloqueado}>
                {t("enter")}
              </Boton>
              <Boton onClick={() => avisar(t("passkeyT"))}>{t("passkeyLogin")}</Boton>
            </div>
            <AccesoSocial />
            <p className="small login-enlace">
              <Link href="/forgot-password">{t("forgotLink")}</Link>
            </p>
            <p className="small login-enlace">
              <Link href="/register">{t("goRegister")}</Link>
            </p>
            <PistaDemo />
          </form>
        )}
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
