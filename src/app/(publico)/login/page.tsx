"use client";

/**
 * Pantalla de acceso (iniciar sesión). Es la versión real de la maqueta: mismo aspecto.
 * El acceso es SIMULADO (sin servidor): sirve cualquier correo con forma válida y una contraseña
 * no vacía. Cuando exista el backend, solo cambia la fuente de datos (datos/mock → API real).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useAviso } from "@/componentes/ui/Avisos";
import { AccesoSocial } from "@/componentes/estructura/AccesoSocial";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { PistaDemo } from "@/componentes/estructura/PistaDemo";
import { ErrorFuente } from "@/datos/errores";
import { useSesion } from "@/datos/sesion";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";

export default function PaginaLogin() {
  const t = useTexto();
  const avisar = useAviso();
  const router = useRouter();
  const { sesion, iniciar, completarDosFactores } = useSesion();
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  // Mensaje de error a mostrar (null = ninguno).
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Segundo paso (2FA): la contraseña ya era correcta y falta el código de la app o uno de recuperación.
  const [pideCodigo, setPideCodigo] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [conRecuperacion, setConRecuperacion] = useState(false);

  // Si ya hay una sesión abierta, no tiene sentido ver el acceso: se va directamente a la bandeja.
  useEffect(() => {
    if (sesion.estado === "autenticado") router.replace("/inbox");
  }, [sesion.estado, router]);

  // Envío del formulario de correo y contraseña (primer paso).
  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const r = await iniciar(correo, clave);
      if (r.tipo === "ok") router.push("/inbox");
      else if (r.tipo === "dos_factores") setPideCodigo(true);
      else setError("loginError");
    } catch (err) {
      // Demasiados intentos (límite del servidor): se dice con claridad; el resto, como un fallo general.
      setError(
        err instanceof ErrorFuente && err.codigo === "demasiadas_peticiones"
          ? "loginTooMany"
          : "errGeneric",
      );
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
        conRecuperacion ? { recuperacion: codigo.trim() } : { codigo: codigo.trim() },
      );
      if (correcto) router.push("/inbox");
      else setError("login2faError");
    } catch (err) {
      setError(
        err instanceof ErrorFuente && err.codigo === "demasiadas_peticiones"
          ? "loginTooMany"
          : "errGeneric",
      );
    } finally {
      setEnviando(false);
    }
  }

  /** Vuelve al primer paso (por si se equivocó de cuenta). */
  function volver() {
    setPideCodigo(false);
    setCodigo("");
    setConRecuperacion(false);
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
              {t(conRecuperacion ? "login2faRecovery" : "login2faHint")}
            </p>
            {error && <Alerta tipo="err">{t(error)}</Alerta>}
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
                disabled={enviando || codigo.trim().length < (conRecuperacion ? 4 : 6)}
              >
                {t("login2faVerify")}
              </Boton>
              <Boton
                onClick={() => {
                  setConRecuperacion(!conRecuperacion);
                  setCodigo("");
                  setError(null);
                }}
              >
                {t(conRecuperacion ? "login2faUseApp" : "login2faUseRecovery")}
              </Boton>
              <Boton onClick={volver}>{t("login2faBack")}</Boton>
            </div>
          </form>
        ) : (
          <form onSubmit={alEnviar} noValidate>
            <Marca enlace />
            <h1 className="login-titulo">{t("loginTitle")}</h1>
            <p className="muted small login-sub">{t("loginSub")}</p>
            {error && <Alerta tipo="err">{t(error)}</Alerta>}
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
              <Boton variante="primary" type="submit" disabled={enviando}>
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
