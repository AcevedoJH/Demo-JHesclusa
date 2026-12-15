"use client";

/**
 * Control del TITULAR sobre los servidores externos de toda la plataforma (BE-6, paso 6.8): ver los de todas las
 * personas, desactivar uno para todos y bloquear un dominio entero (con sus subdominios). Surte efecto al instante:
 * el gateway, «Explorar» y la salud dejan de contactar con él. Las confirmaciones nunca ofrecen «No volver a mostrar».
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { ModalConfirmar } from "@/componentes/ui/ModalConfirmar";
import { IconoEscudo, IconoServidor } from "@/componentes/ui/Iconos";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { ExternoDePlataforma, HostBloqueado } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { formatearFechaHora } from "@/lib/zonaHoraria";

export function ControlExternos() {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const [externos, setExternos] = useState<ExternoDePlataforma[] | null>(null);
  const [hosts, setHosts] = useState<HostBloqueado[]>([]);
  const [error, setError] = useState<unknown>(false);
  const [aDesactivar, setADesactivar] = useState<ExternoDePlataforma | null>(null);
  const [aDesbloquear, setADesbloquear] = useState<HostBloqueado | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [dominio, setDominio] = useState("");
  const [motivo, setMotivo] = useState("");
  const [errorForm, setErrorForm] = useState<ClaveTexto | null>(null);

  // Cada vez que cambia `version` se vuelve a leer (al abrir y después de cada acción).
  const [version, setVersion] = useState(0);
  const cargar = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let activo = true;
    Promise.all([
      datos.servidores.listarExternosDePlataforma(),
      datos.servidores.listarHostsBloqueados(),
    ])
      .then(([e, h]) => {
        if (!activo) return;
        setExternos(e);
        setHosts(h);
        setError(false);
      })
      .catch((err) => activo && setError(err));
    return () => {
      activo = false;
    };
  }, [datos, version]);

  async function cambiarDesactivado(x: ExternoDePlataforma, desactivar: boolean) {
    setOcupado(true);
    try {
      await datos.servidores.desactivarExterno(x.id, desactivar);
      avisar(t(desactivar ? "ctlDisabledToast" : "ctlEnabledToast"));
      setADesactivar(null);
      cargar();
    } catch (err) {
      avisar(t(claveDeError(err)));
    } finally {
      setOcupado(false);
    }
  }

  async function bloquear(evento: FormEvent) {
    evento.preventDefault();
    setErrorForm(null);
    setOcupado(true);
    try {
      await datos.servidores.bloquearHost(dominio, motivo.trim() || undefined);
      avisar(t("ctlBlockedToast"));
      setDominio("");
      setMotivo("");
      cargar();
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "validacion") setErrorForm("ctlHostInvalid");
      else if (err instanceof ErrorFuente && err.codigo === "estado") setErrorForm("ctlHostExists");
      else if (err instanceof ErrorFuente && err.codigo === "limite") setErrorForm("ctlHostLimit");
      else setErrorForm(claveDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  async function desbloquear(h: HostBloqueado) {
    setOcupado(true);
    try {
      await datos.servidores.desbloquearHost(h.host);
      avisar(t("ctlUnblockedToast"));
      setADesbloquear(null);
      cargar();
    } catch (err) {
      avisar(t(claveDeError(err)));
    } finally {
      setOcupado(false);
    }
  }

  if (error) {
    return <ErrorCarga mensaje="errLoad" error={error} onReintentar={cargar} />;
  }
  if (externos === null) {
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  }

  return (
    <section className="zona-titular" aria-labelledby="zona-titular-titulo">
      <div className="zona-titular-cab">
        <h2 id="zona-titular-titulo">{t("ctlZoneTitle")}</h2>
        <span className="zona-titular-sello">{t("ctlZoneBadge")}</span>
      </div>
      <p className="muted small zona-titular-intro">{t("ctlZoneIntro")}</p>

      <div className="ctl-bloque ctl-externos" role="group" aria-labelledby="ctl-titulo">
        <h3 id="ctl-titulo" className="ctl-bloque-titulo">
          <span className="ctl-bloque-icono" aria-hidden="true">
            <IconoServidor />
          </span>
          {t("ctlTitle")}
        </h3>
        <p className="muted small">{t("ctlIntro")}</p>

        <Tarjeta
          className="table-wrap tabla-apilada-caja"
          tabIndex={0}
          role="region"
          aria-label={t("ctlTableLabel")}
        >
          {externos.length === 0 ? (
            <p className="muted small" style={{ padding: 12 }}>
              {t("ctlNone")}
            </p>
          ) : (
            <table className="tabla-apilada">
              <thead>
                <tr>
                  <th>{t("colName")}</th>
                  <th>{t("ctlOwner")}</th>
                  <th>{t("colStatus")}</th>
                  <th>
                    <span className="sin-ver">{t("colActions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {externos.map((x) => (
                  <tr key={x.id}>
                    <td className="celda-nombre">
                      <b>{x.nombre}</b>
                      <div className="muted small mono">{x.host}</div>
                    </td>
                    <td data-label={t("ctlOwner")} style={{ overflowWrap: "anywhere" }}>
                      {x.propietarioCorreo}
                    </td>
                    <td data-label={t("colStatus")}>
                      {x.desactivadoPorTitular && (
                        <Etiqueta estado="rejected">{t("ctlBadgeDisabled")}</Etiqueta>
                      )}{" "}
                      {x.hostBloqueado && (
                        <Etiqueta estado="rejected">{t("ctlBadgeBlocked")}</Etiqueta>
                      )}
                      {!x.desactivadoPorTitular && !x.hostBloqueado && (
                        <Etiqueta estado={x.estado === "online" ? "online" : "offline"} punto>
                          {x.estado === "online" ? t("online") : t("noResp")}
                        </Etiqueta>
                      )}
                      {x.requiereReconfirmacion && (
                        <div style={{ marginTop: 4 }}>
                          <Etiqueta estado="pending">{t("reconfBadge")}</Etiqueta>
                        </div>
                      )}
                    </td>
                    <td className="celda-acciones">
                      {x.desactivadoPorTitular ? (
                        <Boton
                          pequeno
                          disabled={ocupado}
                          aria-label={`${t("ctlEnable")}: ${x.nombre}`}
                          onClick={() => void cambiarDesactivado(x, false)}
                        >
                          {t("ctlEnable")}
                        </Boton>
                      ) : (
                        <Boton
                          pequeno
                          variante="danger"
                          disabled={ocupado}
                          aria-label={`${t("ctlDisable")}: ${x.nombre}`}
                          onClick={() => setADesactivar(x)}
                        >
                          {t("ctlDisable")}
                        </Boton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Tarjeta>
      </div>

      <div className="ctl-bloque ctl-dominios" role="group" aria-labelledby="ctl-dominios-titulo">
        <h3 id="ctl-dominios-titulo" className="ctl-bloque-titulo">
          <span className="ctl-bloque-icono" aria-hidden="true">
            <IconoEscudo />
          </span>
          {t("ctlHostsTitle")}
        </h3>
        <p className="muted small">{t("ctlHostsIntro")}</p>
        <Tarjeta relleno>
          <form onSubmit={bloquear} noValidate>
            {errorForm && <Alerta tipo="err">{t(errorForm)}</Alerta>}
            <div className="ctl-form">
              <Campo
                etiqueta={t("ctlHostLabel")}
                value={dominio}
                placeholder="mcp.ejemplo.com"
                autoComplete="off"
                onChange={(e) => setDominio(e.target.value)}
              />
              <Campo
                etiqueta={t("ctlReasonLabel")}
                value={motivo}
                maxLength={300}
                autoComplete="off"
                onChange={(e) => setMotivo(e.target.value)}
              />
              <Boton
                variante="danger"
                type="submit"
                className="ctl-form-boton"
                disabled={ocupado || dominio.trim() === ""}
              >
                {t("ctlBlock")}
              </Boton>
            </div>
          </form>
          {hosts.length === 0 ? (
            <p className="muted small">{t("ctlHostsNone")}</p>
          ) : (
            <div
              className="table-wrap tabla-apilada-caja"
              tabIndex={0}
              role="region"
              aria-label={t("ctlHostsTitle")}
            >
              <table className="tabla-apilada">
                <thead>
                  <tr>
                    <th>{t("accHost")}</th>
                    <th>{t("ctlReasonLabel")}</th>
                    <th>{t("colDate")}</th>
                    <th>
                      <span className="sin-ver">{t("colActions")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {hosts.map((h) => (
                    <tr key={h.host}>
                      <td className="mono celda-nombre">{h.host}</td>
                      <td className="muted" data-label={t("ctlReasonLabel")}>
                        {h.motivo || "—"}
                      </td>
                      <td className="muted" data-label={t("colDate")}>
                        {formatearFechaHora(h.creadoEn, idioma)}
                      </td>
                      <td className="celda-acciones">
                        <Boton
                          pequeno
                          disabled={ocupado}
                          aria-label={`${t("ctlUnblock")}: ${h.host}`}
                          onClick={() => setADesbloquear(h)}
                        >
                          {t("ctlUnblock")}
                        </Boton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>
      </div>

      <ModalConfirmar
        abierto={aDesactivar !== null}
        titulo={t("ctlDisableTitle")}
        textoAccion={t("ctlDisable")}
        conCasilla={false}
        ocupado={ocupado}
        onCerrar={() => setADesactivar(null)}
        onConfirmar={() => aDesactivar && void cambiarDesactivado(aDesactivar, true)}
      >
        <p style={{ marginTop: 0 }}>
          {t("ctlDisableText", {
            servidor: aDesactivar?.nombre ?? "",
            persona: aDesactivar?.propietarioCorreo ?? "",
          })}
        </p>
      </ModalConfirmar>

      <ModalConfirmar
        abierto={aDesbloquear !== null}
        titulo={t("ctlUnblockTitle")}
        textoAccion={t("ctlUnblock")}
        conCasilla={false}
        ocupado={ocupado}
        onCerrar={() => setADesbloquear(null)}
        onConfirmar={() => aDesbloquear && void desbloquear(aDesbloquear)}
      >
        <p style={{ marginTop: 0 }}>{t("ctlUnblockText", { host: aDesbloquear?.host ?? "" })}</p>
      </ModalConfirmar>
    </section>
  );
}
