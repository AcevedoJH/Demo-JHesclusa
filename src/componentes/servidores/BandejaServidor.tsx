"use client";

/** Pestaña «Bandeja» de un servidor con cola de aprobación: sus contadores y el acceso a la bandeja. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { useDatos } from "@/datos/fuente";
import type { ResumenCola, ServidorMcp } from "@/datos/tipos";
import { usePreferencias } from "@/i18n/proveedor";
import { formatearFechaHora } from "@/lib/zonaHoraria";

export function BandejaServidor({ servidor }: { servidor: ServidorMcp }) {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const [resumen, setResumen] = useState<ResumenCola | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let activo = true;
    datos.servidores
      .resumenCola(servidor.id)
      .then((r) => {
        if (!activo) return;
        setError(null);
        setResumen(r);
      })
      .catch((err: unknown) => activo && setError(err));
    return () => {
      activo = false;
    };
  }, [datos, servidor.id, intento]);

  if (error !== null)
    return (
      <ErrorCarga
        mensaje="srvInboxLoadErr"
        error={error}
        onReintentar={() => {
          setError(null);
          setResumen(null);
          setIntento((n) => n + 1);
        }}
      />
    );
  if (resumen === null)
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );

  const multiuso = servidor.tipo === "multipurpose";
  const cifras = [
    ["srvQPending", resumen.pendientes],
    ["srvQQueued", resumen.enCola],
    ["srvQPublished", resumen.publicadas],
    ["srvQRejected", resumen.rechazadas],
    ["srvQFailed", resumen.conError],
    // El multiuso no tiene papelera ni «próxima publicación».
    ...(multiuso ? [] : ([["srvQTrashed", resumen.papelera]] as const)),
  ] as const;
  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>
        {t(multiuso ? "mqInboxIntro" : "srvInboxIntro")}
      </p>
      <dl className="datos-servidor">
        {cifras.map(([clave, n]) => (
          <div key={clave}>
            <dt>{t(clave)}</dt>
            <dd>{n}</dd>
          </div>
        ))}
        {!multiuso && (
          <div>
            <dt>{t("srvQNext")}</dt>
            <dd>
              {resumen.proximaPublicacion
                ? formatearFechaHora(resumen.proximaPublicacion, idioma)
                : t("srvQNone")}
            </dd>
          </div>
        )}
      </dl>
      <div className="actions" style={{ border: 0, paddingTop: 12 }}>
        <Link href="/inbox" className="btn">
          {t("srvGoInbox")}
        </Link>
      </div>
    </>
  );
}
