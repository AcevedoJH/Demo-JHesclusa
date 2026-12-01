"use client";

/** Pestaña «Actividad» de un servidor: lo que han hecho los agentes por el gateway, lo más reciente primero. */
import { useCallback, useEffect, useState } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { useDatos } from "@/datos/fuente";
import type { EntradaActividad, ServidorMcp } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { formatearFechaHora } from "@/lib/zonaHoraria";

export function ActividadServidor({ servidor }: { servidor: ServidorMcp }) {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const [items, setItems] = useState<EntradaActividad[] | null>(null);
  const [siguiente, setSiguiente] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [cargando, setCargando] = useState(false);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let activo = true;
    datos.servidores
      .actividad(servidor.id)
      .then((p) => {
        if (!activo) return;
        setError(null);
        setItems(p.items);
        setSiguiente(p.siguiente);
      })
      .catch((err: unknown) => activo && setError(err));
    return () => {
      activo = false;
    };
  }, [datos, servidor.id, intento]);

  const cargarMas = useCallback(async () => {
    if (siguiente === null) return;
    setCargando(true);
    try {
      const p = await datos.servidores.actividad(servidor.id, siguiente);
      setItems((previos) => [...(previos ?? []), ...p.items]);
      setSiguiente(p.siguiente);
    } catch (err) {
      setError(err);
    } finally {
      setCargando(false);
    }
  }, [datos, servidor.id, siguiente]);

  if (error !== null)
    return (
      <ErrorCarga
        mensaje="srvActivityLoadErr"
        error={error}
        onReintentar={() => {
          setError(null);
          setItems(null);
          setIntento((n) => n + 1);
        }}
      />
    );
  if (items === null)
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );

  /** Traduce los valores conocidos; los que no, se muestran tal cual los dio el servidor. */
  const texto = (prefijo: string, valor: string) => {
    const clave = `${prefijo}_${valor}` as ClaveTexto;
    return t(clave) === clave ? valor : t(clave);
  };

  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>
        {t("srvActivityIntro")}
      </p>
      {items.length === 0 ? (
        <p className="muted">{t("srvActivityEmpty")}</p>
      ) : (
        <div
          className="table-wrap"
          tabIndex={0}
          role="region"
          aria-label={t("srvActivityLabel", { servidor: servidor.nombre })}
        >
          <table>
            <thead>
              <tr>
                <th>{t("actColWhen")}</th>
                <th>{t("actColToken")}</th>
                <th>{t("actColAction")}</th>
                <th>{t("actColTool")}</th>
                <th>{t("actColResult")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td className="small">{formatearFechaHora(i.cuando, idioma)}</td>
                  <td>{i.tokenNombre ?? "—"}</td>
                  <td>{texto("actAction", i.accion)}</td>
                  <td className="mono small">{i.herramienta ?? "—"}</td>
                  <td>
                    {texto("actResult", i.resultado)}
                    {i.codigo ? <span className="muted small mono"> ({i.codigo})</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {siguiente !== null && (
        <div className="actions" style={{ border: 0, paddingTop: 12 }}>
          <Boton disabled={cargando} onClick={() => void cargarMas()}>
            {t("srvActivityMore")}
          </Boton>
        </div>
      )}
    </>
  );
}
