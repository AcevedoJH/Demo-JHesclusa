"use client";

/**
 * Canal público de denuncias de terceros (`/legal/denuncias`, sin iniciar sesión). Cualquiera puede
 * avisar de contenido que crea ilícito (DSA art. 16; doc 11 §8): qué contenido es, dónde está, por
 * qué es ilícito, nombre y correo de quien avisa (obligatorios salvo abuso sexual infantil, art. 16.2.c) y una declaración de buena fe. Se devuelve un
 * acuse de recibo con una referencia.
 *
 * Anti-spam: un campo trampa que las personas no ven (los robots sí lo rellenan) y el límite de
 * envíos seguidos que aplica el servidor. Los avisos de mala fe reiterados pueden ignorarse.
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
  // Casilla «he leído y acepto» (nunca premarcada).
  const [acepta, setAcepta] = useState(false);
  // Único caso en el que nombre y correo son opcionales (DSA art. 16.2.c).
  const [abusoInfantil, setAbusoInfantil] = useState(false);
  const [trampa, setTrampa] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [acuse, setAcuse] = useState<AcuseDenuncia | null>(null);
  // Si se dio correo, el acuse promete escribir a ese correo.
  const [conCorreo, setConCorreo] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    // Comprobaciones previas para avisar rápido (el servidor las repite siempre).
    if (!contenido.trim() || !ubicacion.trim() || !motivo.trim() || !buenaFe) {
      return setError("repMissing");
    }
    // Nombre y correo son obligatorios salvo en los avisos de abuso sexual infantil.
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

  /** Vacía el formulario para enviar otra notificación. */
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
              {/* Excepción legal: solo en abuso sexual infantil se puede avisar sin identificarse. */}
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

              {/* Campo trampa anti-spam: fuera de pantalla y sin foco. Una persona no lo rellena; un robot sí. */}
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
              {/* reCAPTCHA invisible: solo el aviso de texto, sin enlaces a Google (desde el 2-4-2026 ya no se piden; doc 06 y doc 10). */}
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
