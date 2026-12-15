"use client";

/**
 * Página de UN servidor MCP (`/servers/<id>`, BE-5 paso 5.7): cabecera con su estado y pestañas. En esta entrega:
 * «Resumen» (datos del servidor y comprobación a petición) y «Herramientas» (con los permisos por herramienta).
 * «Actividad», «Bandeja» (si el servidor tiene cola) y «Ajustes», y los botones de conectar, desconectar y eliminar.
 */
import { AlertaServidorCaido, estaCaido } from "./AlertaServidorCaido";
import { useRecargarSecciones } from "@/componentes/panel/ProveedorSecciones";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useConfirmaciones } from "@/componentes/cuenta/useConfirmaciones";
import { useAviso } from "@/componentes/ui/Avisos";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { ModalConfirmar } from "@/componentes/ui/ModalConfirmar";
import { Pestanas, idPanel, idPestana } from "@/componentes/ui/Pestanas";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { ServidorMcp } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import { usePreferencias } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";
import { URL_PUBLICA } from "@/configuracion/sitio";
import { formatearFechaHora } from "@/lib/zonaHoraria";
import { useEsTitular } from "./ConectarClaudeCode";
import { useConfigComando } from "./useConfigComando";
import { comandoConectar } from "@/lib/comandoClaudeCode";
import { AjustesServidor } from "./AjustesServidor";
import { ActividadServidor } from "./ActividadServidor";
import { BandejaServidor } from "./BandejaServidor";
import { ListaHerramientas } from "./ListaHerramientas";
import { ModalEliminarServidor } from "./ModalEliminarServidor";
import { ModalReconfirmar } from "./ModalReconfirmar";
import { ModulosServidor } from "./ModulosServidor";
import { useHace } from "./useHace";

type Seccion = "resumen" | "herramientas" | "actividad" | "bandeja" | "modulos" | "ajustes";
const ID_BASE = "srv";

export function PaginaServidor({ id }: { id: string }) {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const recargarSecciones = useRecargarSecciones();
  const esTitular = useEsTitular();
  const { sistema, modo } = useConfigComando();
  const avisar = useAviso();
  const { hace, refrescar } = useHace();
  // null = cargando; "no_existe" = no hay (o no es suyo).
  const [servidor, setServidor] = useState<ServidorMcp | null | "no_existe">(null);
  const [error, setError] = useState<unknown>(null);
  const [intento, setIntento] = useState(0);
  // Al crear un servidor multiuso desde el catálogo se llega con `?modulo=…`: se abre «Módulos» con esa función.
  const moduloElegido = useSearchParams()?.get("modulo") ?? null;
  const [seccion, setSeccion] = useState<Seccion>(moduloElegido ? "modulos" : "resumen");
  const [comprobando, setComprobando] = useState(false);
  const router = useRouter();
  const { pedir, noVolverAPreguntar } = useConfirmaciones();
  const [confirmandoDesconexion, setConfirmandoDesconexion] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  // Cancelar la configuración de un servidor multiuso recién creado y todavía vacío: se ofrece eliminarlo.
  const [cancelandoAlta, setCancelandoAlta] = useState(false);
  const [quitandoAlta, setQuitandoAlta] = useState(false);
  const [cambiando, setCambiando] = useState(false);
  const [reconfirmando, setReconfirmando] = useState(false);

  useEffect(() => {
    let activo = true;
    datos.servidores
      .obtener(id)
      .then((s) => {
        if (!activo) return;
        setError(null);
        setServidor(s);
      })
      .catch((err: unknown) => {
        if (!activo) return;
        if (err instanceof ErrorFuente && err.codigo === "no_existe") setServidor("no_existe");
        else setError(err);
      });
    return () => {
      activo = false;
    };
  }, [datos, id, intento]);

  /** Vuelve a comprobar el servidor ahora y actualiza lo que se ve. */
  const comprobar = useCallback(async () => {
    setComprobando(true);
    try {
      setServidor(await datos.servidores.comprobar(id));
      refrescar();
      avisar(t("checkDone"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    } finally {
      setComprobando(false);
    }
  }, [datos, id, avisar, refrescar, t]);

  /** Conecta o desconecta (temporal y reversible, ADR-031). */
  const cambiarConexion = useCallback(
    async (conectar: boolean) => {
      setCambiando(true);
      try {
        setServidor(
          conectar ? await datos.servidores.conectar(id) : await datos.servidores.desconectar(id),
        );
        refrescar();
        recargarSecciones();
        avisar(t(conectar ? "srvConnectedToast" : "srvDisconnectedToast"));
      } catch (err) {
        avisar(t(claveDeError(err)));
      } finally {
        setCambiando(false);
      }
    },
    [datos, id, avisar, refrescar, recargarSecciones, t],
  );

  const volver = (
    <p style={{ margin: "0 0 12px" }}>
      <Link href="/servers" className="enlace-volver">
        ← {t("title_servers")}
      </Link>
    </p>
  );

  if (error !== null) {
    return (
      <section>
        {volver}
        <ErrorCarga
          mensaje="srvLoadErr"
          error={error}
          onReintentar={() => {
            setError(null);
            setServidor(null);
            setIntento((n) => n + 1);
          }}
        />
      </section>
    );
  }
  if (servidor === null) {
    return (
      <section>
        {volver}
        <p className="muted" role="status">
          {t("cargando")}
        </p>
      </section>
    );
  }
  if (servidor === "no_existe") {
    return (
      <section>
        {volver}
        <p role="alert">{t("srvNotFound")}</p>
      </section>
    );
  }

  const s = servidor;
  const sinConexion = s.conectado && s.estado === "offline";
  return (
    <section>
      {volver}
      <div
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
          marginBottom: 6,
        }}
      >
        <h2 style={{ margin: 0 }}>{s.nombre}</h2>
        {s.origen === "platform" ? (
          <Etiqueta estado="online">{t("originPlatform")}</Etiqueta>
        ) : (
          <Etiqueta estado="rejected">{t("originExternal")}</Etiqueta>
        )}
        {!s.conectado ? (
          <Etiqueta estado="pending" punto>
            {t("srvDisconnected")}
          </Etiqueta>
        ) : s.estado === "online" ? (
          <Etiqueta estado="online" punto>
            {t("online")}
          </Etiqueta>
        ) : (
          <Etiqueta estado="offline" punto>
            {t("noResp")}
          </Etiqueta>
        )}
      </div>
      <p className="muted small mono" style={{ margin: "0 0 16px" }}>
        /mcp/{s.slug}
      </p>

      {(s.desactivadoPorTitular || s.hostBloqueado) && (
        <Alerta tipo="err" style={{ marginBottom: 16 }}>
          {t(s.desactivadoPorTitular ? "srvDisabledNote" : "srvHostBlockedNote")}
        </Alerta>
      )}

      {s.requiereReconfirmacion && !s.desactivadoPorTitular && !s.hostBloqueado && (
        <Alerta tipo="warn" style={{ marginBottom: 16 }}>
          <p style={{ margin: "0 0 8px" }}>{t("reconfNote")}</p>
          <Boton variante="primary" onClick={() => setReconfirmando(true)}>
            {t("reconfReview")}
          </Boton>
        </Alerta>
      )}

      {estaCaido(s) && (
        <div style={{ marginBottom: 16 }}>
          <AlertaServidorCaido id={s.id} nombre={s.nombre} />
        </div>
      )}

      <Pestanas<Seccion>
        etiqueta={t("srvTabsLabel", { servidor: s.nombre })}
        idBase={ID_BASE}
        activa={seccion}
        onCambio={setSeccion}
        pestanas={[
          { valor: "resumen", texto: t("srvTabSummary") },
          { valor: "herramientas", texto: t("srvTabTools") },
          { valor: "actividad", texto: t("srvTabActivity") },
          ...(s.tipo === "approval-queue" || s.tipo === "multipurpose"
            ? [{ valor: "bandeja" as const, texto: t("srvTabInbox") }]
            : []),
          ...(s.tipo === "multipurpose"
            ? [{ valor: "modulos" as const, texto: t("srvTabModules") }]
            : []),
          { valor: "ajustes", texto: t("srvTabSettings") },
        ]}
      />

      {seccion === "resumen" && (
        <div
          role="tabpanel"
          id={idPanel(ID_BASE, "resumen")}
          aria-labelledby={idPestana(ID_BASE, "resumen")}
        >
          <Tarjeta relleno>
            {!s.conectado && <p className="muted">{t("srvDisconnectedNote")}</p>}
            {s.tipo === "multipurpose" && s.conectado && (s.herramientas ?? 0) === 0 && (
              <Alerta tipo="warn" style={{ marginBottom: 12 }}>
                {t("srvEmptyMulti")}
              </Alerta>
            )}
            {sinConexion && <p className="muted">{t("srvOfflineNote")}</p>}
            <dl className="datos-servidor">
              <div>
                <dt>{t("colStatus")}</dt>
                <dd>
                  {!s.conectado
                    ? t("srvDisconnected")
                    : s.estado === "online"
                      ? t("online")
                      : t("noResp")}
                </dd>
              </div>
              <div>
                <dt>{t("srvAddress")}</dt>
                <dd>
                  <span className="mono small">
                    {URL_PUBLICA}/mcp/{s.slug}
                  </span>{" "}
                  <Boton
                    pequeno
                    onClick={() =>
                      void copiarAlPortapapeles(
                        comandoConectar(s.slug, { sistema, modo, titular: esTitular }),
                      ).then((ok) => avisar(t(ok ? "ccCopied" : "errGeneric")))
                    }
                  >
                    {t("ccCopy")}
                  </Boton>
                  <div className="muted small">{t("srvAddressHint")}</div>
                </dd>
              </div>
              <div>
                <dt>{t("srvCategory")}</dt>
                <dd>{t(`cat_${s.categoria}` as const)}</dd>
              </div>
              <div>
                <dt>{t("colType")}</dt>
                <dd>{s.tipo}</dd>
              </div>
              <div>
                <dt>{t("colTools")}</dt>
                <dd>{s.herramientas ?? "—"}</dd>
              </div>
              <div>
                <dt>{t("colLast")}</dt>
                <dd>
                  {hace(s.ultimaComprobacion)}{" "}
                  <span className="muted small">
                    ({formatearFechaHora(s.ultimaComprobacion, idioma)})
                  </span>
                </dd>
              </div>
              {s.versionServidor && (
                <div>
                  <dt>{t("srvServerVersion")}</dt>
                  <dd className="mono">{s.versionServidor}</dd>
                </div>
              )}
              {s.versionContrato && (
                <div>
                  <dt>{t("srvContractVersion")}</dt>
                  <dd className="mono">{s.versionContrato}</dd>
                </div>
              )}
            </dl>
            <div className="actions" style={{ border: 0, paddingTop: 12, flexWrap: "wrap" }}>
              <Boton disabled={comprobando || !s.conectado} onClick={() => void comprobar()}>
                {t("srvCheckNow")}
              </Boton>
              {s.tipo === "multipurpose" && (
                <Boton
                  variante={(s.herramientas ?? 0) === 0 ? "primary" : "normal"}
                  onClick={() => setSeccion("modulos")}
                >
                  {t("srvConfigure")}
                </Boton>
              )}
              {(s.tipo === "approval-queue" || s.tipo === "multipurpose") && s.conectado && (
                <Link href="/inbox" className="btn">
                  {t("srvGoInbox")}
                </Link>
              )}
              {s.conectado ? (
                <Boton
                  disabled={cambiando}
                  onClick={() =>
                    pedir("desconectarServidor")
                      ? setConfirmandoDesconexion(true)
                      : void cambiarConexion(false)
                  }
                >
                  {t("srvDisconnect")}
                </Boton>
              ) : (
                <Boton
                  variante="primary"
                  disabled={cambiando}
                  onClick={() => void cambiarConexion(true)}
                >
                  {t("srvConnect")}
                </Boton>
              )}
              <Boton variante="danger" alFinal onClick={() => setEliminando(true)}>
                {t("srvDelete")}
              </Boton>
            </div>
          </Tarjeta>
        </div>
      )}

      {seccion === "herramientas" && (
        <div
          role="tabpanel"
          id={idPanel(ID_BASE, "herramientas")}
          aria-labelledby={idPestana(ID_BASE, "herramientas")}
        >
          <Tarjeta relleno>
            {!s.conectado ? (
              <p className="muted">{t("srvDisconnectedNote")}</p>
            ) : (
              <ListaHerramientas
                servidor={s}
                conInterruptores
                etiquetaRegion={t("toolsTitleN", { servidor: s.nombre })}
              />
            )}
          </Tarjeta>
        </div>
      )}

      {seccion === "actividad" && (
        <div
          role="tabpanel"
          id={idPanel(ID_BASE, "actividad")}
          aria-labelledby={idPestana(ID_BASE, "actividad")}
        >
          <Tarjeta relleno>
            {s.conectado || s.estado === "online" ? (
              <ActividadServidor servidor={s} />
            ) : (
              <p className="muted">{t("srvDisconnectedNote")}</p>
            )}
          </Tarjeta>
        </div>
      )}

      {seccion === "bandeja" && (s.tipo === "approval-queue" || s.tipo === "multipurpose") && (
        <div
          role="tabpanel"
          id={idPanel(ID_BASE, "bandeja")}
          aria-labelledby={idPestana(ID_BASE, "bandeja")}
        >
          <Tarjeta relleno>
            {!s.conectado ? (
              <p className="muted">{t("srvDisconnectedNote")}</p>
            ) : (
              <BandejaServidor servidor={s} />
            )}
          </Tarjeta>
        </div>
      )}

      {seccion === "modulos" && s.tipo === "multipurpose" && (
        <div
          role="tabpanel"
          id={idPanel(ID_BASE, "modulos")}
          aria-labelledby={idPestana(ID_BASE, "modulos")}
        >
          <ModulosServidor
            servidorId={s.id}
            {...(moduloElegido ? { soloModulo: moduloElegido } : {})}
            onGuardado={() => {
              // Al guardar, se piden las herramientas (así el servidor las cuenta) y se muestran ya activas.
              void datos.servidores
                .herramientas(s.id)
                .catch(() => undefined)
                .then(() => datos.servidores.obtener(s.id))
                .then((nuevo) => setServidor(nuevo))
                .catch(() => undefined)
                .finally(() => setSeccion("herramientas"));
            }}
            onCancelar={() => {
              // Servidor recién creado y sin ninguna función activada: cancelar = no quedarse con un servidor vacío.
              if (moduloElegido && (s.herramientas ?? 0) === 0) setCancelandoAlta(true);
              else setSeccion("resumen");
            }}
          />
        </div>
      )}

      {seccion === "ajustes" && (
        <div
          role="tabpanel"
          id={idPanel(ID_BASE, "ajustes")}
          aria-labelledby={idPestana(ID_BASE, "ajustes")}
        >
          <AjustesServidor
            key={s.version}
            servidor={s}
            onCambio={setServidor}
            onIrAModulos={() => setSeccion("modulos")}
          />
        </div>
      )}

      <ModalConfirmar
        abierto={confirmandoDesconexion}
        titulo={t("srvDisconnectTitle")}
        textoAccion={t("srvDisconnect")}
        onCerrar={() => setConfirmandoDesconexion(false)}
        onConfirmar={(noVolver) => {
          setConfirmandoDesconexion(false);
          if (noVolver) void noVolverAPreguntar("desconectarServidor");
          void cambiarConexion(false);
        }}
      >
        <p style={{ marginTop: 0 }}>{t("srvDisconnectText")}</p>
      </ModalConfirmar>

      <ModalConfirmar
        abierto={cancelandoAlta}
        titulo={t("srvCancelCreateTitle")}
        textoAccion={t("srvCancelCreateAction")}
        conCasilla={false}
        ocupado={quitandoAlta}
        onCerrar={() => setCancelandoAlta(false)}
        onConfirmar={() => {
          setQuitandoAlta(true);
          datos.servidores
            .eliminar(s.id, s.nombre)
            .then(() => {
              recargarSecciones();
              avisar(t("srvDeletedToast"));
              router.push("/servers");
            })
            .catch(() => {
              setCancelandoAlta(false);
              avisar(t("srvCancelCreateErr"));
            })
            .finally(() => setQuitandoAlta(false));
        }}
      >
        <p style={{ marginTop: 0 }}>{t("srvCancelCreateBody")}</p>
      </ModalConfirmar>

      <ModalReconfirmar
        abierto={reconfirmando}
        servidor={s}
        onCerrar={() => setReconfirmando(false)}
        onHecho={(actualizado) => {
          setServidor(actualizado);
          refrescar();
        }}
      />

      <ModalEliminarServidor
        abierto={eliminando}
        servidor={s}
        onCerrar={() => setEliminando(false)}
        onEliminado={() => {
          setEliminando(false);
          avisar(t("srvDeletedToast"));
          router.push("/servers");
        }}
      />
    </section>
  );
}
