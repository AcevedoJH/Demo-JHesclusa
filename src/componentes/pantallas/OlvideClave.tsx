"use client";

/**
 * Pantalla «OLVIDÉ MI CONTRASEÑA» (BE-14, doc 20 §3.3). La persona escribe su correo y el servidor responde SIEMPRE
 * lo mismo, tenga cuenta o no: aquí tampoco se distingue (mismo mensaje), para no revelar quién tiene cuenta.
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
import { usePreferencias, useTexto } from "@/i18n/proveedor";
import { textoEspera } from "@/lib/tiempoEspera";

export function OlvideClave() {
  const t = useTexto();
  const { idioma } = usePreferencias();
  const datos = useDatos();
  const [correo, setCorreo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [hecho, setHecho] = useState(false);
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [espera, setEspera] = useState<number | null>(null);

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
        setEspera(err.detalle.esperarSegundos ?? null);
        setError(err.detalle.esperarSegundos ? "forgotTooManyIn" : "forgotTooMany");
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
            {error && (
              <Alerta tipo="err">
                {t(error, { tiempo: espera ? textoEspera(espera, idioma) : "" })}
              </Alerta>
            )}
            <div className="form">
              <Campo
                etiqueta={t("email")}
                type="email"
                autoComplete="username"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
              />
              <Boton variante="primary" type="submit" disabled={enviando || !correo.trim()}>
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
