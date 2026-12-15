"use client";

/**
 * Pantalla de acceso (iniciar sesión). Es la versión real de la maqueta: mismo aspecto.
 * El acceso es SIMULADO (sin servidor): sirve cualquier correo con forma válida y una contraseña
 * no vacía. Cuando exista el backend, solo cambia la fuente de datos (datos/mock → API real).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useAviso } from "@/componentes/ui/Avisos";
import { destinoTrasLogin } from "@/lib/volver";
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
  const datos = useDatos();
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  // Mensaje de error a mostrar (null = ninguno).
  const [error, setError] = useState<ClaveTexto | null>(null);
  // Bloqueo por demasiados intentos: cuenta atrás de ESA cuenta. Sobrevive a recargar la página (sessionStorage) y
  // solo se ve mientras el correo escrito sea el de la cuenta bloqueada: con otro correo, el formulario va normal.
  const [bloqueo, setBloqueo] = useState<BloqueoGuardado | null>(null);
  useEffect(() => {
    // Se restaura DESPUÉS de hidratar (en el servidor no existe sessionStorage): leerlo al renderizar daría un
    // HTML distinto en servidor y navegador. Por eso aquí sí hace falta cambiar el estado desde el efecto.
    const guardado = leerBloqueo(Date.now());
    if (guardado) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restaurar lo guardado tras hidratar (ver arriba)
      setBloqueo(guardado);
      setCorreo(guardado.correo);
    }
  }, []);
  // Si se llegó aquí porque el panel cerró la sesión por inactividad, se dice (una sola vez: se borra al leerlo).
  useEffect(() => {
    try {
      if (sessionStorage.getItem(CLAVE_MOTIVO_SALIDA) === "idle") {
        sessionStorage.removeItem(CLAVE_MOTIVO_SALIDA);
        avisar(t("idleClosed"));
      }
    } catch {
      /* sin almacenamiento */
    }
  }, [avisar, t]);
  const bloqueado = bloqueo !== null && normalizarCorreo(correo) === bloqueo.correo;
  const terminarBloqueo = useCallback(() => {
    olvidarBloqueo();
    setBloqueo(null);
  }, []);
  const [enviando, setEnviando] = useState(false);
  // Si se vuelve del proveedor sin haber entrado, el servidor deja aquí el motivo (`?social=`).
  const retornoSocial = mensajeSocial(useRetornoSocial());
  // Segundo paso (2FA): la contraseña ya era correcta y falta el código de la app o uno de recuperación.
  const [pideCodigo, setPideCodigo] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [conRecuperacion, setConRecuperacion] = useState(false);
  // Quien eligió el código por correo no usa aplicación ni códigos de recuperación: se le manda el código al entrar.
  const [porCorreo, setPorCorreo] = useState(false);

  // Si ya hay una sesión abierta, no tiene sentido ver el acceso: se va directamente a la bandeja.
  useEffect(() => {
    if (sesion.estado === "autenticado") router.replace(destinoTrasLogin());
  }, [sesion.estado, router]);

  /** Muestra el motivo del fallo; con «demasiados intentos» dice cuánto hay que esperar. */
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

  // Envío del formulario de correo y contraseña (primer paso).
  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const r = await iniciar(correo, clave);
      if (r.tipo === "ok") router.push(destinoTrasLogin());
      else if (r.tipo === "dos_factores") {
        setPideCodigo(true);
        setPorCorreo(r.metodo === "email");
        if (r.metodo === "email") void datos.acceso.enviarCodigoCorreo().catch(alFallar);
      } else setError("loginError");
    } catch (err) {
      // Demasiados intentos (límite del servidor): se dice con claridad; el resto, como un fallo general.
      alFallar(err);
    } finally {
      setEnviando(false);
    }
  }

  // Segundo paso: el código de 6 dígitos de la aplicación o un código de recuperación.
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
      if (correcto) router.push(destinoTrasLogin());
      else setError("login2faError");
    } catch (err) {
      alFallar(err);
    } finally {
      setEnviando(false);
    }
  }

  /** Vuelve al primer paso (por si se equivocó de cuenta). */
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
