"use client";

/**
 * Contacto con soporte técnico (`/contact`, público: con o sin sesión). Para dudas, problemas o
 * sugerencias. Pide un correo válido para poder responder y devuelve un acuse con referencia.
 * Es distinto del canal de DENUNCIAS (contenido ilícito, `/legal/denuncias`): cada uno tiene su
 * propia página y su propia cola. Anti-spam: campo trampa invisible y límite de envíos seguidos.
 */
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { BotonVolver } from "@/componentes/estructura/BotonVolver";
import { Marca } from "@/componentes/estructura/Marca";
import { PreguntasFrecuentes } from "@/componentes/estructura/PreguntasFrecuentes";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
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
  const { t } = usePreferencias();
  const datos = useDatos();
  const [tipo, setTipo] = useState<TipoContacto>("doubt");
  const [asunto, setAsunto] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [correo, setCorreo] = useState("");
  const [trampa, setTrampa] = useState("");
  // Casilla «he leído y acepto» (nunca premarcada).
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
      setAcuse(await datos.contacto.enviar({ tipo, asunto, mensaje, correo, web: trampa }));
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "limite") setError("conLimit");
      else if (err instanceof ErrorFuente && err.codigo === "validacion") setError("conMissing");
      else setError("errGeneric");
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
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <div className="contacto-pagina">
        <Marca />
        <div className="contacto-grid">
          {/* Izquierda: preguntas frecuentes, por si la respuesta ya está y no hace falta escribir. */}
          <Tarjeta relleno>
            <h2>{t("conFaqTitle")}</h2>
            <PreguntasFrecuentes />
          </Tarjeta>

          {/* Derecha: el formulario. */}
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

                  {/* «He leído y acepto»: nunca premarcada; los enlaces se abren en otra pestaña para no perder lo escrito. */}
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

                  {/* Campo trampa anti-spam: fuera de pantalla y sin foco; una persona no lo rellena, un robot sí. */}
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
                  reCAPTCHA v3 es INVISIBLE (no pide resolver nada). Cuando se conecte, se ocultará la
                  insignia de Google y este texto pasa a ser obligatorio (doc 06 §reCAPTCHA).
                */}
                <p className="muted small" style={{ marginTop: 12 }} data-testid="aviso-recaptcha">
                  {t("conRecaptcha1")}
                  <a
                    href="https://policies.google.com/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("conRecaptchaPrivacy")}
                  </a>
                  {t("conRecaptcha2")}
                  <a
                    href="https://policies.google.com/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("conRecaptchaTerms")}
                  </a>
                  {t("conRecaptcha3")}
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
      <PieLegal />
    </main>
  );
}
