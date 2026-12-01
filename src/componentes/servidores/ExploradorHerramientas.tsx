"use client";

/**
 * Explorador de herramientas: lista lo que anuncia un servidor MCP (nombre, descripción) y permite
 * ver el esquema JSON de los argumentos de cada una. Las descripciones las escribe el propio
 * servidor, por eso no se traducen. (Ejecutar una herramienta a mano llega con la API real, Fase 4.)
 */
import { useEffect, useState } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { IconoCerrar } from "@/componentes/ui/Iconos";
import { Modal } from "@/componentes/ui/Modal";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import type { HerramientaMcp, ServidorMcp } from "@/datos/tipos";
import { useTexto } from "@/i18n/proveedor";

export function ExploradorHerramientas({
  servidor,
  onCerrar,
}: {
  servidor: ServidorMcp;
  /** Cierra esta lista (cada servidor abierto tiene la suya, con su botón de cerrar). */
  onCerrar: () => void;
}) {
  const t = useTexto();
  const datos = useDatos();
  // null = cargando; [] = sin herramientas.
  const [herramientas, setHerramientas] = useState<HerramientaMcp[] | null>(null);
  const [verEsquema, setVerEsquema] = useState<HerramientaMcp | null>(null);
  // Si el servidor no responde, se dice (no se confunde con «no tiene herramientas»). `intento` fuerza otra petición.
  const [fallo, setFallo] = useState<unknown>(null);
  const [intento, setIntento] = useState(0);

  // Se vuelven a pedir las herramientas cada vez que se elige otro servidor.
  useEffect(() => {
    let activo = true;
    datos.servidores
      .herramientas(servidor.id)
      .then((lista) => {
        if (!activo) return;
        setFallo(null);
        setHerramientas(lista);
      })
      .catch((err: unknown) => {
        if (!activo) return;
        setFallo(err);
        setHerramientas([]);
      });
    return () => {
      activo = false;
    };
  }, [datos, servidor.id, intento]);

  return (
    <Tarjeta relleno style={{ marginTop: 16 }} id={`herramientas-${servidor.id}`}>
      <div
        style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}
      >
        <h2 style={{ margin: 0 }}>{t("toolsTitleN", { servidor: servidor.nombre })}</h2>
        <Boton
          pequeno
          aria-label={t("toolsClose", { servidor: servidor.nombre })}
          onClick={onCerrar}
        >
          <span className="icono-inline">
            <IconoCerrar />
          </span>{" "}
          {t("close")}
        </Boton>
      </div>
      {herramientas === null ? (
        <p className="muted" role="status">
          {t("cargando")}
        </p>
      ) : fallo !== null ? (
        <ErrorCarga
          mensaje="toolsError"
          error={fallo}
          onReintentar={() => {
            setHerramientas(null);
            setFallo(null);
            setIntento((n) => n + 1);
          }}
        />
      ) : herramientas.length === 0 ? (
        <p className="muted">{t("toolsNone")}</p>
      ) : (
        <div
          className="table-wrap"
          tabIndex={0}
          role="region"
          aria-label={t("toolsTitleN", { servidor: servidor.nombre })}
        >
          <table>
            <thead>
              <tr>
                <th>{t("tool")}</th>
                <th>{t("desc")}</th>
                <th>
                  <span className="sin-ver">{t("colActions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {herramientas.map((h) => (
                <tr key={h.nombre}>
                  <td className="mono">
                    {h.nombre}
                    {!h.permitida && (
                      <>
                        {" "}
                        <span className="pill offline">{t("toolBlocked")}</span>
                      </>
                    )}
                  </td>
                  <td>{h.descripcion}</td>
                  <td>
                    <Boton pequeno onClick={() => setVerEsquema(h)}>
                      {t("viewSchema")}
                    </Boton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        abierto={verEsquema !== null}
        titulo={t("schemaTitle", { tool: verEsquema?.nombre ?? "" })}
        onCerrar={() => setVerEsquema(null)}
      >
        <pre className="code" tabIndex={0} style={{ maxHeight: 320, overflow: "auto" }}>
          {JSON.stringify(verEsquema?.esquema ?? {}, null, 2)}
        </pre>
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton variante="primary" alFinal onClick={() => setVerEsquema(null)}>
            {t("close")}
          </Boton>
        </div>
      </Modal>
    </Tarjeta>
  );
}
