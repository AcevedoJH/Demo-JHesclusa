"use client";

/**
 * List of an MCP server's tools (really requested from the server): name, description, argument schema and,
 * if requested, a SWITCH per tool with the gateway permissions: what a
 * person blocks cannot be seen or called by any agent. The texts are written by the server itself: they are not
 * translated and are always shown as text.
 *
 * Permission rules (explained on screen):
 *  - "All allowed" (no policy): also the tools the server adds later.
 *  - With a list: ONLY those; a new tool stays BLOCKED until allowed.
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
  /** Shows a switch per tool to decide which ones agents may use. */
  conInterruptores?: boolean;
  /** Accessible name of the table. */
  etiquetaRegion: string;
}) {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // null = loading; [] = no tools.
  const [herramientas, setHerramientas] = useState<HerramientaMcp[] | null>(null);
  // `undefined` = not known yet; `null` = all allowed; list = only those.
  const [politica, setPolitica] = useState<string[] | null | undefined>(undefined);
  const [verEsquema, setVerEsquema] = useState<HerramientaMcp | null>(null);
  // If the server does not respond, it is said (it is not confused with "has no tools"). `intento` forces another request.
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

  /** Saves a new policy and reflects the result; if it fails, it leaves everything as it was and says so. */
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

  /** Allows or blocks ONE tool: it goes from "all" to an explicit list (new ones will be blocked). */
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
