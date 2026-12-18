"use client";

/**
 * SUSPENDED OR BLOCKED ACCOUNT screen.
 *
 * It is the only thing a person with a penalty sees: the session is LIMITED (the server gives 403 `account_suspended`
 * to everything else). It tells them, as DSA art. 17 requires: the category, the explanation the owner wrote, that the
 * decision was taken by A PERSON and how to appeal. From here they can send their statement (up to 3 per decision) for the
 * human review. While the measure lasts they cannot change their data or delete the account: if they want another means of
 * contact, they write it in the statement and ask for it expressly.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { Boton } from "@/componentes/ui/Boton";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { PistaDemo } from "@/componentes/estructura/PistaDemo";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { MODO_DEMO } from "@/configuracion/demo";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { EstadoCuentaSuspendida } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { claveDeCategoria } from "@/lib/categoriasModeracion";

/** Sample state to see each version of the screen in demo mode (`?estado=suspended|blocked`). */
const medidaDemo = (estado: "suspended" | "blocked"): EstadoCuentaSuspendida => ({
  estado,
  avisos: 0,
  medida: {
    tipo: estado === "blocked" ? "block" : "suspend",
    categoria: estado === "blocked" ? "fraud" : "third_data",
    explicacion:
      estado === "blocked"
        ? "Hemos comprobado contenido que parece una estafa o un intento de suplantación y que incumple las Condiciones de uso."
        : "Hemos comprobado contenido con datos personales de terceras personas sin base para tratarlos, lo que incumple las Condiciones de uso.",
    decididaEn: "2026-12-09T10:00:00.000Z",
  },
  declaraciones: [],
  puedeDeclarar: true,
  maxDeclaraciones: 3,
});

export function CuentaSuspendida() {
  const t = useTexto();
  const datos = useDatos();
  const parametros = useSearchParams();

  const [estado, setEstado] = useState<EstadoCuentaSuspendida | null>(null);
  const [fallo, setFallo] = useState(false);
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviada, setEnviada] = useState(false);

  // In demo mode the version can be forced with ?estado=suspended|blocked.
  const forzado = MODO_DEMO ? parametros.get("estado") : null;
  const demo = forzado === "suspended" || forzado === "blocked" ? medidaDemo(forzado) : null;

  useEffect(() => {
    if (forzado === "suspended" || forzado === "blocked") return;
    let activo = true;
    datos.acceso
      .estadoCuentaSuspendida()
      .then((e) => {
        if (activo) setEstado(e);
      })
      .catch(() => {
        if (activo) setFallo(true);
      });
    return () => {
      activo = false;
    };
  }, [datos, forzado]);

  const actual = demo ?? estado;
  const bloqueada = actual?.estado === "blocked";

  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    if (!texto.trim()) return setError("susNeedText");
    setEnviando(true);
    try {
      await datos.acceso.enviarDeclaracion({ texto: texto.trim() });
      setTexto("");
      setEnviada(true);
      if (!demo) setEstado(await datos.acceso.estadoCuentaSuspendida());
    } catch (e) {
      if (e instanceof ErrorFuente && e.codigo === "limite") setError("susErrLimit");
      else if (e instanceof ErrorFuente && e.codigo === "validacion") setError("susErrLen");
      else setError("susErrLen");
    } finally {
      setEnviando(false);
    }
  }

  const fecha = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "long" });

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login wide" aria-busy={actual === null && !fallo}>
        <Marca enlace />
        {fallo ? (
          <Alerta tipo="err">{t("susErrLen")}</Alerta>
        ) : actual === null ? (
          <p className="muted small login-sub">{t("cargando")}</p>
        ) : actual.estado === "active" ? (
          <>
            <Alerta tipo="info">{t("susActive")}</Alerta>
            <p className="small login-enlace">
              <Link href="/">{t("susGoHome")}</Link>
            </p>
          </>
        ) : (
          <>
            <h1 className="login-titulo">{t(bloqueada ? "susTitle3" : "susTitle1")}</h1>
            <Alerta tipo={bloqueada ? "err" : "warn"}>
              {t(bloqueada ? "susAlertMan3" : "susAlertMan1")}
            </Alerta>
            <p className="small">{t(bloqueada ? "susBodyMan3" : "susBodyMan1")}</p>

            {/* Reason for the decision (DSA art. 17): category, explanation, who decided and how to appeal. */}
            {actual.medida && (
              <section aria-labelledby="sus-motivo">
                <h2 id="sus-motivo" className="small" style={{ margin: "12px 0 4px" }}>
                  {t("susWhyTitle")}
                </h2>
                <p className="small" style={{ margin: "0 0 4px" }}>
                  <b>{t("susCategory")}:</b> {t(claveDeCategoria(actual.medida.categoria))} ·{" "}
                  <b>{t("susDecidedOn")}:</b> {fecha(actual.medida.decididaEn)}
                </p>
                {actual.medida.explicacion && (
                  <p className="small" style={{ margin: "0 0 4px", whiteSpace: "pre-line" }}>
                    {actual.medida.explicacion}
                  </p>
                )}
                <p className="small muted" style={{ margin: "0 0 4px" }}>
                  {t("susManual")}
                </p>
                {!bloqueada && (
                  <p className="small muted" style={{ margin: "0 0 4px" }}>
                    {t("susIndef")}
                  </p>
                )}
                <p className="small muted">{t("susClaim")}</p>
              </section>
            )}

            {actual.declaraciones.length > 0 && (
              <section aria-labelledby="sus-enviadas">
                <h2 id="sus-enviadas" className="small" style={{ margin: "12px 0 4px" }}>
                  {t("susSentTitle")}
                </h2>
                <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
                  {actual.declaraciones.map((d) => (
                    <li key={d.id} style={{ whiteSpace: "pre-line" }}>
                      <span className="muted">{fecha(d.creadaEn)}:</span> {d.texto}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {enviada && <Alerta tipo="info">{t("susSent")}</Alerta>}
            {actual.puedeDeclarar ? (
              <form className="form" onSubmit={alEnviar} noValidate>
                {error && <Alerta tipo="err">{t(error)}</Alerta>}
                <AreaTexto
                  etiqueta={t("susMsgLabel")}
                  ayuda={t("susMsgHint")}
                  maxLength={2000}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                />
                <p className="small muted" style={{ margin: 0 }}>
                  {t("susLeft", {
                    n: String(actual.maxDeclaraciones - actual.declaraciones.length),
                    m: String(actual.maxDeclaraciones),
                  })}
                </p>
                <Boton variante="primary" type="submit" disabled={enviando}>
                  {enviando ? t("susSending") : t("susSend")}
                </Boton>
              </form>
            ) : (
              <Alerta tipo="info">{t("susLimit")}</Alerta>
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
