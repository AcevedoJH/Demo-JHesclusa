"use client";

/**
 * "I FORGOT MY PASSWORD" screen. The person types their email and the server ALWAYS answers
 * the same, whether or not they have an account: here too no distinction is made (same message), so as not to reveal who has an account.
 */
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { useDatos } from "@/datos/fuente";
import { ErrorFuente } from "@/datos/errores";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { AvisoEspera } from "@/componentes/ui/AvisoEspera";

export function OlvideClave() {
  const t = useTexto();
  const datos = useDatos();
  const [correo, setCorreo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [hecho, setHecho] = useState(false);
  const [error, setError] = useState<ClaveTexto | null>(null);
  // Until when another link cannot be requested (Unix ms): visible countdown.
  const [hasta, setHasta] = useState<number | null>(null);

  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    if (!correo.trim()) return;
    setError(null);
    setEnviando(true);
    try {
      await datos.acceso.solicitarRecuperacion(correo.trim());
      setHecho(true);
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "demasiadas_peticiones") {
        const segundos = err.detalle.esperarSegundos;
        if (segundos) {
          setHasta(Date.now() + segundos * 1000);
          setError(null);
        } else setError("forgotTooMany");
      } else setError(claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login">
        <Marca enlace />
        <h1 className="login-titulo">{t("forgotTitle")}</h1>
        {hecho ? (
          <div role="status" aria-live="polite">
            <Alerta tipo="ok">{t("forgotDone")}</Alerta>
          </div>
        ) : (
          <form onSubmit={alEnviar} noValidate>
            <p className="muted small login-sub">{t("forgotSub")}</p>
            {hasta !== null && (
              <AvisoEspera hasta={hasta} clave="forgotLocked" alTerminar={() => setHasta(null)} />
            )}
            {error && <Alerta tipo="err">{t(error)}</Alerta>}
            <div className="form">
              <Campo
                etiqueta={t("email")}
                type="email"
                autoComplete="username"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
              />
              <Boton
                variante="primary"
                type="submit"
                disabled={enviando || hasta !== null || !correo.trim()}
              >
                {t("forgotSend")}
              </Boton>
            </div>
          </form>
        )}
        <p className="small" style={{ marginTop: 12 }}>
          <Link href="/login">{t("verGoLogin")}</Link>
        </p>
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
