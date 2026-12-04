"use client";

/**
 * Pantalla de CUENTA SUSPENDIDA TEMPORALMENTE (doc 11 §5.4; maqueta «cuenta suspendida»).
 * Se muestra a la persona cuya cuenta el sistema ha suspendido hasta una revisión humana.
 * El mensaje es siempre «suspensión temporal por posible incumplimiento de las condiciones
 * de uso», nunca «cuenta bloqueada», salvo tras el tercer aviso revisado por una persona.
 * Desde aquí la persona envía su declaración para la revisión (único acceso que le queda).
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { BarraAvisos } from "@/componentes/ui/BarraAvisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { PistaDemo } from "@/componentes/estructura/PistaDemo";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { MODO_DEMO } from "@/configuracion/demo";
import { useDatos } from "@/datos/fuente";
import { useTexto } from "@/i18n/proveedor";
import { correoValido } from "@/lib/validaciones";

type Aviso = 1 | 2 | 3;

export function CuentaSuspendida() {
  const t = useTexto();
  const datos = useDatos();
  const parametros = useSearchParams();

  // Aviso que da el servidor (null mientras carga).
  const [avisoServidor, setAvisoServidor] = useState<Aviso | null>(null);
  const [texto, setTexto] = useState("");
  const [correo, setCorreo] = useState("");
  const [error, setError] = useState<"susNeedText" | "invEmailReq" | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviada, setEnviada] = useState(false);

  // En modo demo se puede forzar el número de aviso con ?aviso=1|2|3 (para ver cada versión).
  const avisoDemo = MODO_DEMO ? Number(parametros.get("aviso")) : NaN;

  const avisoForzado = avisoDemo === 1 || avisoDemo === 2 || avisoDemo === 3 ? avisoDemo : null;

  // En condiciones normales, el aviso lo da el servidor según la cuenta con sesión.
  useEffect(() => {
    if (avisoForzado) return;
    datos.acceso.estadoCuentaSuspendida().then((estado) => setAvisoServidor(estado.aviso));
  }, [avisoForzado, datos]);

  // Lo que se muestra: el forzado en modo demo, o el del servidor.
  const aviso: Aviso | null = avisoForzado ?? avisoServidor;

  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    if (!texto.trim()) return setError("susNeedText");
    if (!correoValido(correo)) return setError("invEmailReq");
    setEnviando(true);
    await datos.acceso.enviarDeclaracion({ texto: texto.trim(), correo: correo.trim() });
    setEnviando(false);
    setEnviada(true);
  }

  const bloqueada = aviso === 3;

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login wide" aria-busy={aviso === null}>
        <Marca enlace />
        {aviso === null ? (
          <p className="muted small login-sub">{t("cargando")}</p>
        ) : (
          <>
            <h1 className="login-titulo">{t(bloqueada ? "susTitle3" : "susTitle1")}</h1>
            <BarraAvisos aviso={aviso} etiqueta={t(`susAlert${aviso}` as const)} />
            <Alerta tipo={bloqueada ? "err" : "warn"}>{t(`susAlert${aviso}` as const)}</Alerta>
            <p className="small">{t(bloqueada ? "susBody3" : "susBody12")}</p>

            {enviada ? (
              <Alerta tipo="info">{t("susSent")}</Alerta>
            ) : (
              <form className="form" onSubmit={alEnviar} noValidate>
                {error && <Alerta tipo="err">{t(error)}</Alerta>}
                <AreaTexto
                  etiqueta={t("susMsgLabel")}
                  ayuda={t("susMsgHint")}
                  maxLength={2000}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                />
                <Campo
                  etiqueta={t("susContact")}
                  type="email"
                  autoComplete="email"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                />
                <Boton variante="primary" type="submit" disabled={enviando}>
                  {enviando ? t("susSending") : t("susSend")}
                </Boton>
              </form>
            )}
            <p className="small login-enlace">
              <Link href="/login">{t("susBack")}</Link>
            </p>
          </>
        )}
        <PistaDemo />
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
