"use client";

/**
 * Pantalla «Servidores MCP»: los servidores registrados en la cuenta. Cada uno lleva una insignia
 * que indica quién lo opera: «Plataforma» (el titular) o «Externo» (un tercero, con declaración de
 * confianza firmada; doc 12). Desde aquí se exploran sus herramientas, se reintenta la conexión y
 * se añaden servidores externos.
 */
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { claveDeError } from "@/i18n/errores";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import type { ServidorMcp } from "@/datos/tipos";
import { usePreferencias } from "@/i18n/proveedor";
import { formatearFechaHora } from "@/lib/zonaHoraria";
import { AlertaServidorCaido, estaCaido } from "./AlertaServidorCaido";
import { ExploradorHerramientas } from "./ExploradorHerramientas";
import { Modal } from "@/componentes/ui/Modal";
import { ModalAnadirMiServidor } from "./ModalAnadirMiServidor";
import { ModalAnadirServidor } from "./ModalAnadirServidor";
import { useSesion } from "@/datos/sesion";
import { ControlExternos } from "./ControlExternos";
import { useHace } from "./useHace";

export function Servidores() {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const { hace, refrescar } = useHace();
  // null = cargando.
  const [servidores, setServidores] = useState<ServidorMcp[] | null>(null);
  const [error, setError] = useState<unknown>(false);
  const [intento, setIntento] = useState(0);
  // Servidores cuyas herramientas se están viendo, en el orden en que se abrieron (el último, abajo).
  const [explorandoIds, setExplorandoIds] = useState<string[]>([]);
  const [comprobando, setComprobando] = useState<string | null>(null);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [modalMioAbierto, setModalMioAbierto] = useState(false);
  // Ventana para elegir qué tipo de servidor añadir (solo móvil estrecho y solo el titular).
  const [modalElegirAbierto, setModalElegirAbierto] = useState(false);
  const { sesion } = useSesion();
  const esTitular = sesion.estado === "autenticado" && sesion.usuario.rol === "owner";

  useEffect(() => {
    let activo = true;
    datos.servidores
      .listar()
      .then((lista) => {
        if (activo) setServidores(lista);
      })
      .catch((err) => {
        if (activo) setError(err);
      });
    return () => {
      activo = false;
    };
  }, [datos, intento]);

  /** Vuelve a comprobar la conexión de un servidor y actualiza su fila. */
  async function reintentar(id: string) {
    setComprobando(id);
    try {
      const actualizado = await datos.servidores.comprobar(id);
      setServidores((lista) => (lista ?? []).map((s) => (s.id === id ? actualizado : s)));
      refrescar();
      avisar(t("checkDone"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    } finally {
      setComprobando(null);
    }
  }

  if (error)
    return (
      <ErrorCarga
        mensaje="srvLoadErr"
        error={error}
        onReintentar={() => {
          setError(false);
          setIntento((n) => n + 1);
        }}
      />
    );
  if (servidores === null) {
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  }
  /** Abre el explorador de un servidor debajo de los que ya están abiertos (si ya estaba, no se repite). */
  function abrirExplorador(id: string) {
    setExplorandoIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
  }
  // La columna «Alerta» solo existe mientras haya algún servidor caído.
  const hayCaidos = servidores.some(estaCaido);
  const explorando = explorandoIds
    .map((id) => servidores.find((s) => s.id === id))
    .filter((s): s is ServidorMcp => s !== undefined);

  return (
    <section>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 14,
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <p className="muted" style={{ margin: 0 }}>
          {t("serversIntro")}
        </p>
        {/* Escritorio: dos botones claros (el nuestro y el de un tercero). En móvil estrecho el titular ve UNO solo
            («Añadir servidor») que abre una ventana para elegir cuál; quien no es titular solo tiene el externo. */}
        <div className="srv-botones">
          {esTitular && (
            <Boton className="srv-solo-ancho" onClick={() => setModalMioAbierto(true)}>
              {t("mineAdd")}
            </Boton>
          )}
          <Boton
            className={esTitular ? "srv-solo-ancho" : undefined}
            variante="primary"
            onClick={() => setModalAbierto(true)}
          >
            {t("addServer")}
          </Boton>
          {esTitular && (
            <Boton
              className="srv-solo-estrecho"
              variante="primary"
              onClick={() => setModalElegirAbierto(true)}
            >
              {t("addServerShort")}
            </Boton>
          )}
        </div>
      </div>

      <Tarjeta
        className="table-wrap tarjeta-servidores tabla-apilada-caja"
        tabIndex={0}
        role="region"
        aria-label={t("title_servers")}
      >
        <table className="tabla-apilada">
          <thead>
            <tr>
              <th>{t("colName")}</th>
              <th>{t("colType")}</th>
              <th>{t("colStatus")}</th>
              {hayCaidos && <th>{t("srvAlertCol")}</th>}
              <th>{t("colTools")}</th>
              <th>{t("colLast")}</th>
              <th>
                <span className="sin-ver">{t("colActions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {servidores.map((s) => (
              <tr key={s.id}>
                <td className="celda-nombre">
                  <b>{s.nombre}</b>{" "}
                  {s.origen === "platform" ? (
                    <Etiqueta estado="online">{t("originPlatform")}</Etiqueta>
                  ) : (
                    <Etiqueta
                      estado="rejected"
                      title={
                        s.declaracion
                          ? t("declSigned", {
                              fecha: formatearFechaHora(s.declaracion.aceptadaEn, idioma),
                            })
                          : undefined
                      }
                    >
                      {t("originExternal")}
                    </Etiqueta>
                  )}
                  <div className="muted small mono">/mcp/{s.slug}</div>
                </td>
                <td data-label={t("colType")}>{s.tipo}</td>
                <td data-label={t("colStatus")}>
                  {!s.conectado ? (
                    // Desconectado por la persona (ADR-031): manda sobre el resultado de la última comprobación.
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
                  {/* Un externo que cambió lo que se firmó no se puede usar hasta reconfirmarlo (BE-6, 6.6). */}
                  {s.desactivadoPorTitular && (
                    <div style={{ marginTop: 4 }}>
                      <Etiqueta estado="rejected">{t("ctlBadgeDisabled")}</Etiqueta>
                    </div>
                  )}
                  {s.hostBloqueado && (
                    <div style={{ marginTop: 4 }}>
                      <Etiqueta estado="rejected">{t("ctlBadgeBlocked")}</Etiqueta>
                    </div>
                  )}
                  {s.requiereReconfirmacion && !s.desactivadoPorTitular && !s.hostBloqueado && (
                    <div style={{ marginTop: 4 }}>
                      <Etiqueta estado="pending">{t("reconfBadge")}</Etiqueta>
                    </div>
                  )}
                </td>
                {hayCaidos && (
                  <td data-label={t("srvAlertCol")}>
                    {estaCaido(s) ? <AlertaServidorCaido id={s.id} nombre={s.nombre} /> : null}
                  </td>
                )}
                <td data-label={t("colTools")}>{s.herramientas ?? "—"}</td>
                <td className="muted" data-label={t("colLast")}>
                  {hace(s.ultimaComprobacion)}
                </td>
                <td className="celda-acciones">
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {/* Un servidor desconectado no se consulta (409): solo se ofrece «Gestionar» para volver a conectarlo. */}
                    {!s.conectado ? null : s.estado === "online" ? (
                      <Boton pequeno onClick={() => abrirExplorador(s.id)}>
                        {t("explore")}
                      </Boton>
                    ) : (
                      <Boton
                        pequeno
                        disabled={comprobando === s.id}
                        onClick={() => reintentar(s.id)}
                      >
                        {t("retry")}
                      </Boton>
                    )}
                    <Link href={`/servers/${s.id}`} className="btn sm">
                      {t("srvManage")}
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Tarjeta>

      {explorando.map((s) => (
        <ExploradorHerramientas
          key={s.id}
          servidor={s}
          onCerrar={() => setExplorandoIds((ids) => ids.filter((id) => id !== s.id))}
        />
      ))}

      <Modal
        abierto={modalElegirAbierto}
        titulo={t("addChooseTitle")}
        onCerrar={() => setModalElegirAbierto(false)}
      >
        <div className="form">
          <Boton
            variante="primary"
            onClick={() => {
              setModalElegirAbierto(false);
              setModalMioAbierto(true);
            }}
          >
            {t("mineAdd")}
          </Boton>
          <p className="muted small" style={{ margin: 0 }}>
            {t("addChooseMine")}
          </p>
          <Boton
            onClick={() => {
              setModalElegirAbierto(false);
              setModalAbierto(true);
            }}
          >
            {t("addServer")}
          </Boton>
          <p className="muted small" style={{ margin: 0 }}>
            {t("addChooseExternal")}
          </p>
        </div>
      </Modal>
      <ModalAnadirServidor
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        onAnadido={(nuevo) => setServidores((lista) => [...(lista ?? []), nuevo])}
      />
      <ModalAnadirMiServidor
        abierto={modalMioAbierto}
        onCerrar={() => setModalMioAbierto(false)}
        onAnadido={(nuevo) => setServidores((lista) => [...(lista ?? []), nuevo])}
      />

      {esTitular && <ControlExternos />}
    </section>
  );
}
