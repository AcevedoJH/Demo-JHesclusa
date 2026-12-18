"use client";

/**
 * Public channel for third-party reports (`/legal/denuncias`, without signing in). Anybody can
 * report content they believe unlawful (DSA art. 16): what content it is, where it is, why it is
 * unlawful, name and email of the reporter (mandatory except child sexual abuse, art. 16.2.c) and a good-faith declaration. An
 * acknowledgement of receipt with a reference is returned.
 *
 * Anti-spam: a honeypot field people do not see (robots do fill it in) and the limit of
 * consecutive sends the server applies. Repeated bad-faith notices may be ignored.
 */
import { claveDeError } from "@/i18n/errores";
import { useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { BotonVolver } from "@/componentes/estructura/BotonVolver";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { AcuseDenuncia } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { correoValido } from "@/lib/validaciones";

const MAX_TEXTO = 2000;
const MAX_UBICACION = 500;

export function PaginaDenuncias() {
  const { t, idioma } = usePreferencias();
  const datos = useDatos();
  const [contenido, setContenido] = useState("");
  const [ubicacion, setUbicacion] = useState("");
  const [motivo, setMotivo] = useState("");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [buenaFe, setBuenaFe] = useState(false);
  // "I have read and accept" checkbox (never pre-ticked).
  const [acepta, setAcepta] = useState(false);
  // The only case where name and email are optional (DSA art. 16.2.c).
  const [abusoInfantil, setAbusoInfantil] = useState(false);
  const [trampa, setTrampa] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [acuse, setAcuse] = useState<AcuseDenuncia | null>(null);
  // If an email was given, the acknowledgement promises to write to that email.
  const [conCorreo, setConCorreo] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    // Prior checks to warn quickly (the server always repeats them).
    if (!contenido.trim() || !ubicacion.trim() || !motivo.trim() || !buenaFe) {
      return setError("repMissing");
    }
    // Name and email are mandatory except in child-sexual-abuse notices.
    if (!abusoInfantil && (!nombre.trim() || !correo.trim())) return setError("repMissing");
    if (correo.trim() !== "" && !correoValido(correo)) return setError("repEmailBad");
    if (!acepta) return setError("repNeedAccept");
    setError(null);
    setEnviando(true);
    try {
      setAcuse(
        await datos.denuncias.enviar({
          contenido,
          ubicacion,
          motivo,
          nombre,
          correo,
          buenaFe,
          abusoInfantil,
          web: trampa,
          idioma,
        }),
      );
      setConCorreo(correo.trim() !== "");
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "limite") setError("repLimit");
      else if (err instanceof ErrorFuente && err.codigo === "validacion") setError("repMissing");
      else setError(claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  /** Empties the form to send another notification. */
  function otra() {
    setContenido("");
    setUbicacion("");
    setMotivo("");
    setNombre("");
    setCorreo("");
    setBuenaFe(false);
    setAbusoInfantil(false);
    setAcepta(false);
    setAcuse(null);
  }

  return (
    <MarcoPublico>
      <Tarjeta relleno className="legal">
        <h1>{t("repTitle")}</h1>
        {acuse ? (
          <>
            <h2>{t("repSentTitle")}</h2>
            <Alerta tipo="ok">
              {t("repSent", { ref: acuse.referencia })}{" "}
              {t(conCorreo ? "repSentEmail" : "repSentNoEmail")}
            </Alerta>
            <p>
              <b>{t("repSentTitle")}:</b>{" "}
              <span className="mono" data-testid="referencia-denuncia">
                {acuse.referencia}
              </span>
            </p>
            <p>
              <Boton pequeno onClick={otra}>
                {t("repAnother")}
              </Boton>
            </p>
          </>
        ) : (
          <form onSubmit={enviar} noValidate>
            <p className="muted">{t("repIntro")}</p>
            <div className="form">
              <AreaTexto
                etiqueta={t("repContent")}
                ayuda={t("repContentHint")}
                maxLength={MAX_TEXTO}
                value={contenido}
                onChange={(e) => setContenido(e.target.value)}
                style={{ minHeight: 70 }}
              />
              <Campo
                etiqueta={t("repWhere")}
                maxLength={MAX_UBICACION}
                value={ubicacion}
                onChange={(e) => setUbicacion(e.target.value)}
              />
              <AreaTexto
                etiqueta={t("repWhy")}
                maxLength={MAX_TEXTO}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                style={{ minHeight: 90 }}
              />
              {/* Legal exception: only for child sexual abuse can one report without identifying oneself. */}
              <Casilla
                checked={abusoInfantil}
                onChange={(e) => setAbusoInfantil(e.target.checked)}
                aria-describedby="rep-child-ayuda"
              >
                {t("repChild")}
              </Casilla>
              <p id="rep-child-ayuda" className="muted small" style={{ margin: "-6px 0 0" }}>
                {t("repChildHint")}
              </p>
              <Campo
                etiqueta={t(abusoInfantil ? "repNameOpt" : "repName")}
                autoComplete="name"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
              />
              <Campo
                etiqueta={t(abusoInfantil ? "repEmailOpt" : "repEmail")}
                type="email"
                autoComplete="email"
                ayuda={t(abusoInfantil && correo.trim() === "" ? "repEmailNone" : "repEmailHint")}
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
              />
              <Casilla checked={buenaFe} onChange={(e) => setBuenaFe(e.target.checked)}>
                {t("repGoodFaith")}
              </Casilla>

              {/* "I have read and accept": never pre-ticked; links open in another tab so what was typed is not lost. */}
              <Casilla checked={acepta} onChange={(e) => setAcepta(e.target.checked)}>
                {t("conAcceptPre")}{" "}
                <a href="/legal/privacidad" target="_blank" rel="noopener noreferrer">
                  {t("conAcceptPrivacy")}
                </a>{" "}
                {t("conAcceptAnd")}{" "}
                <a href="/legal/terminos" target="_blank" rel="noopener noreferrer">
                  {t("conAcceptTerms")}
                </a>
                .
              </Casilla>

              {/* Anti-spam honeypot field: off-screen and without focus. A person does not fill it in; a robot does. */}
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: -10000,
                  width: 1,
                  height: 1,
                  overflow: "hidden",
                }}
              >
                <label>
                  {t("repTrap")}
                  <input
                    name="web"
                    tabIndex={-1}
                    autoComplete="off"
                    value={trampa}
                    onChange={(e) => setTrampa(e.target.value)}
                  />
                </label>
              </div>

              {error && <Alerta tipo="err">{t(error)}</Alerta>}
              <p className="muted small">{t("repMisuse")}</p>
              {/* Invisible reCAPTCHA: only the text notice, without links to Google (since 2 April 2026 they are no longer requested). */}
              <p className="muted small" data-testid="aviso-recaptcha">
                {t("conRecaptcha")}
              </p>
            </div>
            <div className="actions" style={{ border: 0, marginTop: 12 }}>
              <Boton variante="primary" type="submit" alFinal disabled={enviando}>
                {t("repSend")}
              </Boton>
            </div>
          </form>
        )}
        <p style={{ marginTop: 12 }}>
          <BotonVolver />
        </p>
      </Tarjeta>
    </MarcoPublico>
  );
}
