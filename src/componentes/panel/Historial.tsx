"use client";

/** History: all publications with their state, date and detail (rejection or error reason). */
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { ErrorFuente } from "@/datos/errores";
import { EmpezarAqui } from "./EmpezarAqui";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { usePreferencias } from "@/i18n/proveedor";
import { formatearFechaHora } from "@/lib/zonaHoraria";
import { SelectorServidor } from "./SelectorServidor";
import { useBandeja } from "./ProveedorBandeja";

export function Historial() {
  const { idioma, t } = usePreferencias();
  const { publicaciones, cargando, error, recargar } = useBandeja();

  if (cargando && publicaciones.length === 0) {
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  }
  // With no server the API answers "does not exist": not a failure nor "under construction", it is an empty account.
  if (error instanceof ErrorFuente && error.codigo === "no_existe") return <EmpezarAqui />;
  if (error) return <ErrorCarga mensaje="errLoad" error={error} onReintentar={recargar} />;

  return (
    <>
      <SelectorServidor categoria="social" />
      <Tarjeta className="table-wrap" tabIndex={0} role="region" aria-label={t("title_history")}>
        <table>
          <thead>
            <tr>
              <th>{t("colPost")}</th>
              <th>{t("colServer")}</th>
              <th>{t("colStatus")}</th>
              <th>{t("colDate")}</th>
              <th>{t("colDetail")}</th>
            </tr>
          </thead>
          <tbody>
            {publicaciones
              .filter((p) => !p.enPapelera)
              .map((p) => (
                <tr key={p.id}>
                  <td>
                    <b>{p.texto?.split("\n")[0] || `(${p.medio.tipo})`}</b>
                    <div className="muted small mono">{p.id}</div>
                  </td>
                  <td>{p.servidor}</td>
                  <td>
                    <Etiqueta estado={p.estado}>{t(`st_${p.estado}` as const)}</Etiqueta>
                  </td>
                  <td className="muted">{formatearFechaHora(p.publicarEn, idioma)}</td>
                  <td className="muted small">{p.rechazoMotivo ?? p.error ?? "—"}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </Tarjeta>
    </>
  );
}
