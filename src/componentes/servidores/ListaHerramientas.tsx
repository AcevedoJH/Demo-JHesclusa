"use client";

/**
 * Lista de herramientas de un servidor MCP (las pide al servidor de verdad): nombre, descripción, esquema de los
 * argumentos y, si se pide, un INTERRUPTOR por herramienta con los permisos del gateway (ADR-040): lo que una
 * persona bloquea no lo ve ni lo puede llamar ningún agente. Los textos los escribe el propio servidor: no se
 * traducen y se muestran siempre como texto.
 *
 * Reglas de los permisos (se explican en pantalla):
 *  - «Todas permitidas» (sin política): también las herramientas que el servidor añada después.
 *  - Con una lista: SOLO esas; una herramienta nueva queda BLOQUEADA hasta que se permita.
 */
import { useCallback, useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { Modal } from "@/componentes/ui/Modal";
import { useDatos } from "@/datos/fuente";
import type { HerramientaMcp, ServidorMcp } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import { useTexto } from "@/i18n/proveedor";

export function ListaHerramientas({
  servidor,
  conInterruptores = false,
  etiquetaRegion,
}: {
  servidor: ServidorMcp;
  /** Muestra un interruptor por herramienta para decidir cuáles pueden usar los agentes. */
  conInterruptores?: boolean;
  /** Nombre accesible de la tabla. */
  etiquetaRegion: string;
}) {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // null = cargando; [] = sin herramientas.
  const [herramientas, setHerramientas] = useState<HerramientaMcp[] | null>(null);
  // `undefined` = aún no se sabe; `null` = todas permitidas; lista = solo esas.
  const [politica, setPolitica] = useState<string[] | null | undefined>(undefined);
  const [verEsquema, setVerEsquema] = useState<HerramientaMcp | null>(null);
  // Si el servidor no responde, se dice (no se confunde con «no tiene herramientas»). `intento` fuerza otra petición.
  const [fallo, setFallo] = useState<unknown>(null);
  const [intento, setIntento] = useState(0);
  const [guardando, setGuardando] = useState(false);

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
    if (conInterruptores) {
      datos.servidores
        .politicaHerramientas(servidor.id)
        .then((p) => {
          if (activo) setPolitica(p);
        })
        .catch(() => {
          if (activo) setPolitica(undefined);
        });
    }
    return () => {
      activo = false;
    };
  }, [datos, servidor.id, intento, conInterruptores]);

  /** Guarda una política nueva y refleja el resultado; si falla, deja todo como estaba y lo dice. */
  const guardar = useCallback(
    async (nueva: string[] | null) => {
      if (guardando) return;
      setGuardando(true);
      try {
        const guardada = await datos.servidores.fijarPoliticaHerramientas(servidor.id, nueva);
        setPolitica(guardada);
        setHerramientas((lista) =>
          (lista ?? []).map((h) => ({
            ...h,
            permitida: guardada === null || guardada.includes(h.nombre),
          })),
        );
        avisar(t("toolPolicySaved"));
      } catch (err) {
        avisar(t(claveDeError(err)));
      } finally {
        setGuardando(false);
      }
    },
    [datos, servidor.id, guardando, avisar, t],
  );

  /** Permite o bloquea UNA herramienta: pasa de «todas» a una lista explícita (las nuevas quedarán bloqueadas). */
  function cambiar(nombre: string, permitir: boolean) {
    const nombres = (herramientas ?? []).map((h) => h.nombre);
    const actual = politica === null || politica === undefined ? nombres : politica;
    const nueva = permitir ? [...new Set([...actual, nombre])] : actual.filter((n) => n !== nombre);
    void guardar(nueva);
  }

  if (herramientas === null) {
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  }
  if (fallo !== null) {
    return (
      <ErrorCarga
        mensaje="toolsError"
        error={fallo}
        onReintentar={() => {
          setHerramientas(null);
          setFallo(null);
          setIntento((n) => n + 1);
        }}
      />
    );
  }
  if (herramientas.length === 0) return <p className="muted">{t("toolsNone")}</p>;

  return (
    <>
      {conInterruptores && politica !== undefined && (
        <div className="small muted" style={{ margin: "0 0 10px" }}>
          <p style={{ margin: "0 0 6px" }}>
            {politica === null ? t("toolPolicyAll") : t("toolPolicyList")}
          </p>
          <p style={{ margin: "0 0 6px" }}>{t("toolReconnectNote")}</p>
          {politica !== null && (
            <Boton pequeno disabled={guardando} onClick={() => void guardar(null)}>
              {t("toolAllowAll")}
            </Boton>
          )}
        </div>
      )}
      <div className="table-wrap" tabIndex={0} role="region" aria-label={etiquetaRegion}>
        <table>
          <thead>
            <tr>
              {conInterruptores && politica !== undefined && <th>{t("toolAllowedCol")}</th>}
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
                {conInterruptores && politica !== undefined && (
                  <td>
                    <input
                      type="checkbox"
                      role="switch"
                      className="interruptor"
                      checked={h.permitida}
                      disabled={guardando}
                      aria-label={t("toolAllowN", { tool: h.nombre })}
                      onChange={(e) => cambiar(h.nombre, e.target.checked)}
                    />
                  </td>
                )}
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
    </>
  );
}
