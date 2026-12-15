"use client";

/**
 * Pantalla de REGISTRO con invitación (doc 23 §2; maqueta «registro»).
 *
 * Cómo funciona:
 *  1. La persona llega desde el enlace del correo: /register?i=<token>. El token se guarda
 *     en memoria y se QUITA de la barra de direcciones (para que no quede en el historial).
 *  2. Con el token, el servidor devuelve el correo invitado y el campo queda fijado.
 *  3. Debe escribir el código de invitación (que le dio el titular por otro canal), su
 *     contraseña, su fecha de nacimiento y marcar dos casillas (edad y términos).
 *  4. El servidor lo comprueba todo junto. Si algo de la invitación falla, el mensaje es
 *     siempre el mismo; tras 5 intentos fallidos la invitación se bloquea.
 * Las validaciones de aquí solo avisan rápido; el servidor repite todas.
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
import { claveValida, correoValido } from "@/lib/validaciones";

/** Un error mostrado al usuario: la clave del texto y, a veces, los intentos que quedan. */
interface ErrorFormulario {
  clave: ClaveTexto;
  intentosRestantes?: number | null;
}

export function Registro() {
  const t = useTexto();
  const avisar = useAviso();
  const datos = useDatos();
  const router = useRouter();
  const parametros = useSearchParams();

  // Token del enlace de invitación. Se lee UNA vez al abrir la pantalla (valor inicial del estado)
  // y se conserva aunque luego se quite de la dirección.
  const [token] = useState<string | null>(() => parametros.get("i"));
  // Indica si el componente sigue en pantalla (para no actualizar estado ya desmontado).
  const montado = useRef(true);

  // Campos del formulario.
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

  // Estado de la pantalla.
  const [error, setError] = useState<ErrorFormulario | null>(null);
  const [bloqueada, setBloqueada] = useState(false);
  const [enviando, setEnviando] = useState(false);

  // Marca cuándo el componente sigue en pantalla, para no actualizar estado ya desmontado.
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  // Al llegar desde el enlace: quitar el token de la dirección y pedir el correo invitado.
  useEffect(() => {
    if (!token) return;
    window.history.replaceState(null, "", "/register"); // el token ya no queda visible en la URL
    datos.acceso.consultarInvitacion(token).then((invitacion) => {
      if (montado.current && invitacion) {
        setCorreo(invitacion.correo);
        setCorreoFijado(true);
      }
    });
  }, [token, datos]);

  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    if (bloqueada) return setError({ clave: "regErrLocked" });

    // Comprobaciones rápidas del formulario (el servidor las repite).
    const edad = calcularEdad(nacimiento);
    if (!correoValido(correo) || !claveValida(clave) || clave !== clave2 || edad === null) {
      return setError({ clave: "regErrFields" });
    }
    if (edad < EDAD_MINIMA) return setError({ clave: "regErrAge" });
    if (nombreUsuario.trim() === "" || nombreCompleto.trim().length < 3) {
      return setError({ clave: "regErrFields" });
    }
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

          {/* Sin el enlace de invitación no se puede completar el registro: se explica. */}
          {!token && !correoFijado && <Alerta tipo="info">{t("regNoLink")}</Alerta>}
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
              ayuda={t("regPwHint")}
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
