"use client";

/**
 * Contact with technical support (`/contact`, public: with or without a session). For doubts, problems or
 * suggestions. It asks for a valid email so it can reply and returns an acknowledgement with a reference.
 * It is different from the REPORTS channel (unlawful content, `/legal/denuncias`): each has its
 * own page and its own queue. Anti-spam: invisible honeypot field and a limit of consecutive sends.
 */
import { claveDeError } from "@/i18n/errores";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { BotonVolver } from "@/componentes/estructura/BotonVolver";
import { PreguntasFrecuentes } from "@/componentes/estructura/PreguntasFrecuentes";
import { MarcoPublico } from "@/componentes/sitio/MarcoPublico";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { AcuseContacto, TipoContacto } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { correoValido } from "@/lib/validaciones";

const TIPOS: { valor: TipoContacto; texto: ClaveTexto }[] = [
  { valor: "doubt", texto: "conTypeDoubt" },
  { valor: "problem", texto: "conTypeProblem" },
  { valor: "suggestion", texto: "conTypeSuggestion" },
];

export function PaginaContacto() {
  const { t, idioma } = usePreferencias();
  const datos = useDatos();
  const [tipo, setTipo] = useState<TipoContacto>("doubt");
  const [asunto, setAsunto] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [correo, setCorreo] = useState("");
  const [trampa, setTrampa] = useState("");
  // "I have read and accept" checkbox (never pre-ticked).
  const [acepta, setAcepta] = useState(false);
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [acuse, setAcuse] = useState<AcuseContacto | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    if (!asunto.trim() || !mensaje.trim() || !correoValido(correo)) return setError("conMissing");
    if (!acepta) return setError("conNeedAccept");
    setError(null);
    setEnviando(true);
    try {
      setAcuse(await datos.contacto.enviar({ tipo, asunto, mensaje, correo, web: trampa, idioma }));
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "limite") setError("conLimit");
      else if (err instanceof ErrorFuente && err.codigo === "validacion") setError("conMissing");
      else setError(claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  function otro() {
    setAsunto("");
    setMensaje("");
    setAcepta(false);
    setAcuse(null);
  }

  return (
    <MarcoPublico ancho>
      <div className="contacto-pagina">
        <div className="contacto-grid">
          {/* Left: frequently asked questions, in case the answer is already there and there is no need to write. */}
          <Tarjeta relleno>
            <h2>{t("conFaqTitle")}</h2>
            <PreguntasFrecuentes limite={6} />
          </Tarjeta>

          {/* Right: the form. */}
          <Tarjeta relleno>
            <h1>{t("conTitle")}</h1>
            {acuse ? (
              <>
                <h2>{t("conSentTitle")}</h2>
                <Alerta tipo="ok">{t("conSent", { ref: acuse.referencia })}</Alerta>
                <p>
                  <span className="mono" data-testid="referencia-contacto">
                    {acuse.referencia}
                  </span>
                </p>
                <p>
                  <Boton pequeno onClick={otro}>
                    {t("conAnother")}
                  </Boton>
                </p>
              </>
            ) : (
              <form onSubmit={enviar} noValidate>
                <p className="muted">
                  {t("conIntro")} <Link href="/help">{t("conHelpLink")}</Link>
                </p>
                {/* Indicative period (TODO-OWNER: set by the owner; it is not a legal promise). */}
                <p className="muted small" data-testid="plazo-respuesta">
                  {t("conReplyTime")}
                </p>
                <div className="form">
                  <div className="field">
                    <label htmlFor="con-tipo">{t("conType")}</label>
                    <select
                      id="con-tipo"
                      value={tipo}
                      onChange={(e) => setTipo(e.target.value as TipoContacto)}
                    >
                      {TIPOS.map((x) => (
                        <option key={x.valor} value={x.valor}>
                          {t(x.texto)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Campo
                    etiqueta={t("conSubject")}
                    maxLength={120}
                    value={asunto}
                    onChange={(e) => setAsunto(e.target.value)}
                  />
                  <AreaTexto
                    etiqueta={t("conMessage")}
                    ayuda={t("conNoSecrets")}
                    maxLength={2000}
                    value={mensaje}
                    onChange={(e) => setMensaje(e.target.value)}
                    style={{ minHeight: 110 }}
                  />
                  <Campo
                    etiqueta={t("conEmail")}
                    type="email"
                    autoComplete="email"
                    ayuda={t("conEmailHint")}
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                  />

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

                  {/* Anti-spam honeypot field: off-screen and without focus; a person does not fill it in, a robot does. */}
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
                      {t("conTrap")}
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
                </div>
                {/*
                 * reCAPTCHA is INVISIBLE (it asks to solve nothing). If its badge is hidden, Google only
                 * requires stating that it is used: "This site is protected by reCAPTCHA.". Since
                 * 2 April 2026 Google recommends NOT linking to its policy or its terms
                 * (no longer needed: the controller is this site); the privacy information goes in
                 * OUR privacy and cookies policy.
                 */}
                <p className="muted small" style={{ marginTop: 12 }} data-testid="aviso-recaptcha">
                  {t("conRecaptcha")}
                </p>
                <div className="actions" style={{ border: 0, marginTop: 12 }}>
                  <Boton variante="primary" type="submit" alFinal disabled={enviando}>
                    {t("conSend")}
                  </Boton>
                </div>
              </form>
            )}
          </Tarjeta>
        </div>
        <p style={{ marginTop: 16 }}>
          <BotonVolver />
        </p>
      </div>
    </MarcoPublico>
  );
}
