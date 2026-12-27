"use client";

/**
 * CONSENT screen: ChatGPT (or another authorised application) asks for access to ONE of
 * your servers and the person decides. Rules of the screen:
 *  - It says clearly WHO asks (name and domain), for WHICH server, what it WILL be able to do and what NOT.
 *  - Permissions can be granted partially (read only). Nothing is ticked "on the sly": those the application asked for
 *    appear ticked and can be removed; you cannot grant more than requested.
 *  - Both buttons weigh the same (no visual tricks): "Allow access" and "Do not allow".
 *  - Without strong 2FA it cannot be allowed (same as creating a token): it is explained and denying is possible.
 *  - No session → access is requested again by going through sign-in.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Casilla } from "@/componentes/ui/Casilla";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import { useSesion } from "@/datos/sesion";
import type { AlcanceOauth, ConsentimientoOauth } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { peticionOauthPendiente, retornoSeguro } from "@/lib/oauthRetorno";

type Estado =
  | { tipo: "cargando" }
  | { tipo: "invalida" }
  | { tipo: "error"; error: unknown }
  | { tipo: "lista"; datos: ConsentimientoOauth }
  | { tipo: "volviendo" }
  | { tipo: "denegado"; app: string; destino: string | null };

/** How many tools are shown under each permission before summarising the rest ("…and N more"). */
const MAX_VISIBLES = 6;
/** How long the "access denied" notice is shown before going back to the application by itself. */
const ESPERA_VOLVER_MS = 4000;

/** What each permission grants, per group (module): "Read" = query-only ones; "Propose/Act" = the rest. */
function gruposDelAlcance(
  grupos: ConsentimientoOauth["servidor"]["grupos"],
  alcance: AlcanceOauth,
) {
  if (grupos === null) return null;
  return grupos
    .map((g) => ({
      ...g,
      herramientas: g.herramientas.filter((h) => h.soloLectura === (alcance === "mcp:read")),
    }))
    .filter((g) => g.herramientas.length > 0);
}

/** The permissions offered: those requested that have some tool behind them (if the list could be queried). */
function alcancesConHerramientas(d: ConsentimientoOauth): AlcanceOauth[] {
  return d.alcances.filter((a) => {
    const g = gruposDelAlcance(d.servidor.grupos, a);
    return g === null || g.length > 0;
  });
}

export function Consentimiento() {
  const t = useTexto();
  const datos = useDatos();
  const { sesion } = useSesion();
  // The signed query left by `/authorize` (everything after "?").
  const [consulta, setConsulta] = useState<string | null>(null);
  const [estado, setEstado] = useState<Estado>({ tipo: "cargando" });
  const [marcados, setMarcados] = useState<AlcanceOauth[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [errorDecidir, setErrorDecidir] = useState<ClaveTexto | null>(null);

  useEffect(() => {
    // Read AFTER hydration: on the server there is no browser address and the HTML must match.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the browser address after hydration
    setConsulta(window.location.search.replace(/^\?/, ""));
  }, []);

  // No session: the request is resumed through sign-in (with the original parameters, not the expired signature).
  useEffect(() => {
    if (consulta === null || sesion.estado !== "anonimo") return;
    const original = peticionOauthPendiente(consulta);
    window.location.replace(original ? `/login?${original.toString()}` : "/login");
  }, [consulta, sesion.estado]);

  // With a session: the server is asked what is being requested (and it also checks the server is yours).
  useEffect(() => {
    if (consulta === null || sesion.estado !== "autenticado") return;
    if (consulta.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- with no query there is nothing to load
      setEstado({ tipo: "invalida" });
      return;
    }
    let activo = true;
    datos.oauth.ver(consulta).then(
      (d) => {
        if (!activo) return;
        setMarcados(alcancesConHerramientas(d));
        setEstado({ tipo: "lista", datos: d });
      },
      (err: unknown) => {
        if (!activo) return;
        const invalida =
          err instanceof ErrorFuente && (err.codigo === "no_existe" || err.codigo === "validacion");
        setEstado(invalida ? { tipo: "invalida" } : { tipo: "error", error: err });
      },
    );
    return () => {
      activo = false;
    };
  }, [consulta, sesion.estado, datos]);

  // After denying, it goes back to the application by itself after a few seconds (the "Go back" button does it at once).
  const destinoNegado = estado.tipo === "denegado" ? estado.destino : null;
  useEffect(() => {
    if (!destinoNegado) return;
    const id = window.setTimeout(() => window.location.assign(destinoNegado), ESPERA_VOLVER_MS);
    return () => window.clearTimeout(id);
  }, [destinoNegado]);

  async function decidir(aceptar: boolean) {
    if (consulta === null) return;
    setOcupado(true);
    setErrorDecidir(null);
    // On denial the person ALWAYS sees the "access denied" notice (nothing is granted, even if something fails on the way).
    const app = estado.tipo === "lista" ? estado.datos.aplicacion.nombre : "";
    if (!aceptar) {
      let retorno: string | null = null;
      try {
        const d = await datos.oauth.decidir(consulta, false);
        retorno = d && retornoSeguro(d) ? d : null;
      } catch {
        retorno = null;
      }
      setOcupado(false);
      setEstado({ tipo: "denegado", app, destino: retorno });
      return;
    }
    try {
      const destino = await datos.oauth.decidir(consulta, aceptar, aceptar ? marcados : undefined);
      if (!retornoSeguro(destino)) throw new ErrorFuente("respuesta_invalida");
      setEstado({ tipo: "volviendo" });
      window.location.assign(destino);
    } catch (err) {
      setOcupado(false);
      setErrorDecidir(
        err instanceof ErrorFuente && err.codigo === "prohibido"
          ? "oauthNeed2fa"
          : err instanceof ErrorFuente && err.codigo === "no_existe"
            ? "oauthInvalid"
            : claveDeError(err),
      );
    }
  }

  function alternar(a: AlcanceOauth, puesto: boolean) {
    setMarcados((m) => (puesto ? [...new Set([...m, a])] : m.filter((x) => x !== a)));
  }

  const cargando =
    consulta === null ||
    sesion.estado !== "autenticado" ||
    estado.tipo === "cargando" ||
    estado.tipo === "volviendo";

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login">
        <Marca enlace />
        {estado.tipo === "invalida" ? (
          <>
            <h1 className="login-titulo">{t("oauthConsentTitle", { app: "…" })}</h1>
            <Alerta tipo="err">{t("oauthInvalid")}</Alerta>
            <p className="small login-enlace">
              <Link href="/">{t("goHome")}</Link>
            </p>
          </>
        ) : estado.tipo === "denegado" ? (
          <div data-testid="acceso-denegado">
            <h1 className="login-titulo">{t("oauthDeniedTitle")}</h1>
            <Alerta tipo="info">{t("oauthDeniedBody", { app: estado.app || "…" })}</Alerta>
            {estado.destino ? (
              <Boton variante="primary" onClick={() => window.location.assign(estado.destino!)}>
                {t("oauthDeniedBack", { app: estado.app || "…" })}
              </Boton>
            ) : null}
            <p className="small login-enlace">
              <Link href="/">{t("goHome")}</Link>
            </p>
          </div>
        ) : estado.tipo === "error" ? (
          <Alerta tipo="err">{t(claveDeError(estado.error))}</Alerta>
        ) : estado.tipo === "lista" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (marcados.length > 0) void decidir(true);
            }}
            noValidate
          >
            <h1 className="login-titulo">
              {t("oauthConsentTitle", { app: estado.datos.aplicacion.nombre })}
            </h1>
            <p className="muted small login-sub">
              {t("oauthConsentIntro", {
                app: estado.datos.aplicacion.nombre,
                domain: estado.datos.aplicacion.dominio,
                server: estado.datos.servidor.nombre,
              })}
            </p>
            {!estado.datos.dosFactoresOk && <Alerta tipo="warn">{t("oauthNeed2fa")}</Alerta>}
            {errorDecidir && <Alerta tipo="err">{t(errorDecidir)}</Alerta>}
            <fieldset className="form" style={{ border: 0, padding: 0, margin: "12px 0" }}>
              <legend className="small">
                <b>{t("oauthCanTitle")}</b>
              </legend>
              {estado.datos.servidor.grupos?.length === 0 && (
                <Alerta tipo="warn">{t("oauthToolsNone")}</Alerta>
              )}
              {estado.datos.servidor.grupos === null && (
                <p className="small muted" style={{ margin: "0 0 6px" }}>
                  {t("oauthToolsUnknown")}
                </p>
              )}
              {alcancesConHerramientas(estado.datos).map((a) => {
                const srv = estado.datos.servidor;
                const grupos = gruposDelAlcance(srv.grupos, a);
                return (
                  <div key={a}>
                    <Casilla
                      checked={marcados.includes(a)}
                      onChange={(e) => alternar(a, e.target.checked)}
                    >
                      {t(
                        a === "mcp:read"
                          ? "oauthScopeRead"
                          : srv.conCola
                            ? "oauthScopeProposeQueue"
                            : "oauthScopeAct",
                        { server: srv.nombre },
                      )}
                    </Casilla>
                    {grupos?.map((g) => (
                      <div key={g.id} className="small muted" style={{ margin: "0 0 8px 28px" }}>
                        {(grupos.length > 1 || srv.grupos!.length > 1) && (
                          <b>{g.nombre || t("oauthToolsOther")}</b>
                        )}
                        <ul style={{ margin: "2px 0 0" }}>
                          {g.herramientas.slice(0, MAX_VISIBLES).map((h) => (
                            <li key={h.nombre}>
                              <code>{h.nombre}</code>
                              {h.descripcion ? ` — ${h.descripcion}` : ""}
                            </li>
                          ))}
                          {g.herramientas.length > MAX_VISIBLES && (
                            <li>
                              {t("oauthToolsMore", { n: g.herramientas.length - MAX_VISIBLES })}
                            </li>
                          )}
                        </ul>
                      </div>
                    ))}
                  </div>
                );
              })}
            </fieldset>
            {estado.datos.servidor.origen === "external" && (
              <Alerta tipo="warn">
                {t("oauthThirdParty", { host: estado.datos.servidor.host ?? "?" })}
              </Alerta>
            )}
            <p className="small" style={{ marginBottom: 4 }}>
              <b>{t("oauthCannotTitle")}</b>
            </p>
            <ul className="small muted" style={{ marginTop: 0 }}>
              <li>{t(estado.datos.servidor.conCola ? "oauthCannot1" : "oauthCannot1Direct")}</li>
              <li>{t("oauthCannot2")}</li>
              <li>{t("oauthCannot3")}</li>
            </ul>
            {marcados.length === 0 && <Alerta tipo="info">{t("oauthNoScopes")}</Alerta>}
            <div className="form">
              <Boton
                variante="primary"
                type="submit"
                disabled={ocupado || marcados.length === 0 || !estado.datos.dosFactoresOk}
              >
                {t("oauthAccept")}
              </Boton>
              <Boton type="button" disabled={ocupado} onClick={() => void decidir(false)}>
                {t("oauthDeny")}
              </Boton>
            </div>
          </form>
        ) : (
          <p className="muted" role="status">
            {cargando && estado.tipo === "volviendo" ? t("oauthGoing") : t("cargando")}
          </p>
        )}
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
