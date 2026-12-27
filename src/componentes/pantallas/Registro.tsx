"use client";

/**
 * SIGN-UP screen with an invitation.
 *
 * How it works:
 *  1. The person arrives from the email link: /register?i=<token>. The token is kept
 *     in memory and REMOVED from the address bar (so it does not stay in the history).
 *  2. With the token, the server returns the invited email and the field is fixed.
 *  3. They must type the invitation code (which the owner gave them through another channel), their
 *     password, their date of birth and tick two checkboxes (age and terms).
 *  4. The server checks everything together. If anything about the invitation fails, the message is
 *     always the same; after 5 failed attempts the invitation is blocked.
 * The validations here only warn quickly; the server repeats them all.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { PistaDemo } from "@/componentes/estructura/PistaDemo";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { useDatos } from "@/datos/fuente";
import { useTexto } from "@/i18n/proveedor";
import type { ClaveTexto } from "@/i18n/es";
import { calcularEdad, EDAD_MINIMA, hoyIso } from "@/lib/edad";
import { correoValido, errorDeClave } from "@/lib/validaciones";
import { AyudaClave } from "@/componentes/ui/AyudaClave";
import { esProveedorSocial, mensajeSocial, useRetornoSocial } from "@/lib/retornoSocial";
import { AccesoSocial } from "@/componentes/estructura/AccesoSocial";
import { REGISTRO_CON_PROVEEDOR } from "@/configuracion/sitio";
import type { IdentidadSocial } from "@/datos/tipos";

/** An error shown to the user: the text key and, sometimes, the attempts left. */
interface ErrorFormulario {
  clave: ClaveTexto;
  intentosRestantes?: number | null;
}

/** Visible name of each provider. */
const NOMBRE_PROVEEDOR = { google: "Google", microsoft: "Microsoft", github: "GitHub" } as const;

/** Is the email the provider proved the invitation's? (With no email fixed yet, it is accepted.) */
function coincide(probado: string | null, escrito: string, fijado: boolean): boolean {
  if (!probado) return false;
  return !fijado || probado.toLowerCase() === escrito.trim().toLowerCase();
}

// The invitation token is removed from the address bar; on going to the provider and back it would be lost. It is stored
// ONLY in this tab (sessionStorage) right before leaving and is deleted as soon as it is used.
const CLAVE_TOKEN_REGISTRO = "jah-registro-i";
function guardarToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(CLAVE_TOKEN_REGISTRO, token);
  } catch {
    /* no storage: the invitation link will have to be opened again */
  }
}
function leerTokenGuardado(): string | null {
  try {
    // It is not deleted here (React may call state initialisation twice): it is deleted on use, in the effect.
    return sessionStorage.getItem(CLAVE_TOKEN_REGISTRO);
  } catch {
    return null;
  }
}

export function Registro() {
  const t = useTexto();
  const avisar = useAviso();
  const datos = useDatos();
  const router = useRouter();
  const parametros = useSearchParams();

  // Invitation link token. It is read ONCE on opening the screen (initial state value)
  // and kept even if it is later removed from the address.
  // If one returns from a provider (`?social=`), the token was stored in this tab before leaving (see `guardarToken`).
  const [token] = useState<string | null>(() => parametros.get("i") ?? leerTokenGuardado());
  // Return from the provider: either the provider id (identity confirmed) or the reason for a failure.
  const retorno = useRetornoSocial();
  const mensajeRetorno = mensajeSocial(retorno);
  const [identidad, setIdentidad] = useState<IdentidadSocial | null>(null);
  // Indicates whether the component is still on screen (so as not to update already unmounted state).
  const montado = useRef(true);

  // Form fields.
  const [codigo, setCodigo] = useState("");
  const [correo, setCorreo] = useState("");
  const [correoFijado, setCorreoFijado] = useState(false);
  const [clave, setClave] = useState("");
  const [clave2, setClave2] = useState("");
  const [nacimiento, setNacimiento] = useState("");
  const [declaraEdad, setDeclaraEdad] = useState(false);
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [nombreUsuario, setNombreUsuario] = useState("");
  const [nombreCompleto, setNombreCompleto] = useState("");
  const [declaraIdentidad, setDeclaraIdentidad] = useState(false);

  // Screen state.
  const [error, setError] = useState<ErrorFormulario | null>(null);
  const [bloqueada, setBloqueada] = useState(false);
  const [enviando, setEnviando] = useState(false);

  // Marks when the component is still on screen, so as not to update already unmounted state.
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  // On arriving from the link: remove the token from the address and ask for the invited email.
  useEffect(() => {
    if (!token) return;
    window.history.replaceState(null, "", "/register"); // the token is no longer visible in the URL
    try {
      sessionStorage.removeItem(CLAVE_TOKEN_REGISTRO);
    } catch {
      /* nothing to delete */
    }
    datos.acceso.consultarInvitacion(token).then((invitacion) => {
      if (montado.current && invitacion) {
        setCorreo(invitacion.correo);
        setCorreoFijado(true);
      }
    });
  }, [token, datos]);

  // After confirming identity with a provider: the server is asked for what it proved (email) to show it.
  useEffect(() => {
    if (!esProveedorSocial(retorno)) return;
    let vivo = true;
    datos.acceso
      .identidadSocial()
      .then((i) => vivo && setIdentidad(i))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [retorno, datos]);

  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    if (bloqueada) return setError({ clave: "regErrLocked" });

    // Quick form checks (the server repeats them).
    const edad = calcularEdad(nacimiento);
    // If only ONE thing fails it says which; if several fail, the general notice ("check the fields").
    const fallos: ClaveTexto[] = [];
    if (!correoValido(correo)) fallos.push("regErrEmail");
    const errClave = errorDeClave(clave);
    if (errClave) fallos.push(errClave);
    else if (clave !== clave2) fallos.push("regErrPwMatch");
    if (edad === null) fallos.push("regErrDob");
    if (nombreUsuario.trim() === "" || nombreCompleto.trim().length < 3) fallos.push("regErrName");
    if (fallos.length > 1) return setError({ clave: "regErrFields" });
    if (fallos.length === 1) return setError({ clave: fallos[0]! });
    if (edad !== null && edad < EDAD_MINIMA) return setError({ clave: "regErrAge" });
    if (!declaraEdad || !aceptaTerminos || !declaraIdentidad) {
      return setError({ clave: "regErrChecks" });
    }

    setEnviando(true);
    const resultado = await datos.acceso.registrar({
      tokenInvitacion: token,
      codigo,
      correo,
      clave,
      fechaNacimiento: nacimiento,
      declaraMayorEdad: declaraEdad,
      aceptaTerminos,
      nombreUsuario: nombreUsuario.trim(),
      nombreCompleto: nombreCompleto.trim(),
      declaraIdentidad,
    });
    if (!montado.current) return;
    setEnviando(false);

    if (resultado.ok) {
      avisar(t("regOk"));
      router.push("/login");
    } else if (resultado.motivo === "invitacion") {
      setError({ clave: "regErrInvite", intentosRestantes: resultado.intentosRestantes });
    } else if (resultado.motivo === "bloqueada") {
      setBloqueada(true);
      setError({ clave: "regErrLocked" });
    } else if (resultado.motivo === "menor") {
      setError({ clave: "regErrAge" });
    } else {
      setError({ clave: "regErrFields" });
    }
  }

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login wide">
        <form onSubmit={alEnviar} noValidate>
          <Marca enlace />
          <h1 className="login-titulo">{t("regTitle")}</h1>
          <p className="muted small login-sub">{t("regSub")}</p>

          {/* Without the invitation link sign-up cannot be completed: it is explained. */}
          {!token && !correoFijado && <Alerta tipo="info">{t("regNoLink")}</Alerta>}
          {mensajeRetorno && <Alerta tipo={mensajeRetorno.tipo}>{t(mensajeRetorno.clave)}</Alerta>}
          {identidad && (
            <Alerta tipo={coincide(identidad.correo, correo, correoFijado) ? "ok" : "info"}>
              {t(
                coincide(identidad.correo, correo, correoFijado)
                  ? "socialRegVerified"
                  : "socialRegMismatch",
                {
                  proveedor: NOMBRE_PROVEEDOR[identidad.proveedor],
                  correo: identidad.correo ?? "—",
                },
              )}
            </Alerta>
          )}
          {error && (
            <Alerta tipo="err">
              {t(error.clave)}
              {error.intentosRestantes != null &&
                ` ${t("regTriesLeft", { n: error.intentosRestantes })}`}
            </Alerta>
          )}

          <div className="form">
            <Campo
              etiqueta={t("regInvite")}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder={t("regInvitePh")}
              autoComplete="off"
              ayuda={t("regInviteHint")}
            />
            <Campo
              etiqueta={t("email")}
              type="email"
              autoComplete="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              readOnly={correoFijado}
              ayuda={correoFijado ? t("regFromLink") : undefined}
            />
            <Campo
              etiqueta={t("regFullName")}
              value={nombreCompleto}
              maxLength={100}
              autoComplete="name"
              onChange={(e) => setNombreCompleto(e.target.value)}
              ayuda={t("regFullNameHint")}
            />
            <Campo
              etiqueta={t("regUserName")}
              value={nombreUsuario}
              maxLength={60}
              autoComplete="username"
              onChange={(e) => setNombreUsuario(e.target.value)}
              ayuda={t("regUserNameHint")}
            />
            <Campo
              etiqueta={t("password")}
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
            <Campo
              etiqueta={t("regDob")}
              type="date"
              autoComplete="bday"
              max={hoyIso()}
              value={nacimiento}
              onChange={(e) => setNacimiento(e.target.value)}
              ayuda={t("regDobHint")}
            />
            <Casilla checked={declaraEdad} onChange={(e) => setDeclaraEdad(e.target.checked)}>
              {t("regAge")}
            </Casilla>
            <Casilla
              checked={declaraIdentidad}
              onChange={(e) => setDeclaraIdentidad(e.target.checked)}
            >
              {t("regIdentity")}
            </Casilla>
            <Casilla checked={aceptaTerminos} onChange={(e) => setAceptaTerminos(e.target.checked)}>
              {t("regTermsA")}
              <Link href="/legal/terminos" target="_blank">
                {t("footTerms")}
              </Link>
              {t("regTermsC")}
              <Link href="/legal/privacidad" target="_blank">
                {t("footPriv")}
              </Link>
              {t("regTermsD")}
            </Casilla>
            <Boton variante="primary" type="submit" disabled={enviando || bloqueada}>
              {enviando ? t("regSending") : t("regSubmit")}
            </Boton>
          </div>

          {REGISTRO_CON_PROVEEDOR ? (
            <AccesoSocial intencion="register" alSalir={() => guardarToken(token)} />
          ) : (
            <p className="muted small login-nota">{t("socialRegSoon")}</p>
          )}
          <p className="small login-enlace">
            <Link href="/login">{t("regBack")}</Link>
          </p>
          <p className="muted small login-nota">{t("regVerify")}</p>
          <PistaDemo />
        </form>
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
