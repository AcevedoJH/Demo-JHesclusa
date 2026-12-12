"use client";

/**
 * Registro de actividad de UNA cuenta, visto solo por el titular (decisión 2026-12-12): para resolver dudas o
 * peticiones de la persona y para investigar. Se abre en una VENTANA GRANDE aparte (con su propio desplazamiento,
 * para que un registro largo no alargue la ficha), con «Copiar», «Descargar JSON» y «Cerrar». No se carga hasta
 * pulsar el botón y cada consulta queda anotada en la auditoría. La persona no ve este registro. Sin contenidos ni
 * secretos: acción, fecha, quién y desde qué IP.
 */
import { useState } from "react";
import { createPortal } from "react-dom";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Modal } from "@/componentes/ui/Modal";
import { useDatos } from "@/datos/fuente";
import type { EntradaRegistro } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";
import { descargarJson } from "@/lib/descargar";
import { formatearFechaHora } from "@/lib/zonaHoraria";

const ACTORES: Record<EntradaRegistro["actor"], ClaveTexto> = {
  self: "logActorSelf",
  owner: "logActorOwner",
  system: "logActorSystem",
  unknown: "logActorUnknown",
  other: "logActorOther",
};

/** Lo que se copia o descarga: el mismo registro, con nombres de campo estables (en inglés, como la API). */
export function registroParaExportar(id: string, filas: EntradaRegistro[]) {
  return {
    account_id: id,
    exported_at: new Date().toISOString(),
    entries: filas.map((f) => ({
      at: f.en,
      action: f.accion,
      actor: f.actor,
      ip: f.ip,
      server: f.servidor,
      reference: f.referencia,
      details: f.detalles,
    })),
  };
}

export function RegistroCuenta({ id }: { id: string }) {
  const { t, idioma } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const [abierto, setAbierto] = useState(false);
  const [filas, setFilas] = useState<EntradaRegistro[] | null>(null);
  const [error, setError] = useState<ClaveTexto | null>(null);

  async function abrir() {
    setAbierto(true);
    setFilas(null);
    setError(null);
    try {
      setFilas(await datos.usuarios.registro(id));
    } catch (e) {
      setError(claveDeError(e));
    }
  }

  async function copiar() {
    if (!filas) return;
    const ok = await copiarAlPortapapeles(JSON.stringify(registroParaExportar(id, filas), null, 2));
    if (ok) avisar(t("logCopied"));
  }

  const ventana = (
    <Modal
      abierto={abierto}
      titulo={t("logTitle")}
      onCerrar={() => setAbierto(false)}
      ancho="min(1000px, 100%)"
    >
      <p className="small muted" style={{ margin: "0 0 10px" }}>
        {t("logIntro")}
      </p>
      {error && <Alerta tipo="err">{t(error)}</Alerta>}
      {!error && filas === null && <p className="small muted">{t("logLoading")}</p>}
      {filas !== null &&
        (filas.length === 0 ? (
          <p className="small muted">{t("logEmpty")}</p>
        ) : (
          // Límite de alto propio: si el registro crece, aparece la barra de desplazamiento dentro de la ventana.
          <div
            className="registro-scroll"
            style={{ maxHeight: "min(60vh, 560px)", overflow: "auto" }}
            tabIndex={0}
            role="region"
            aria-label={t("logTitle")}
          >
            <table className="small" data-testid="registro-cuenta" style={{ width: "100%" }}>
              <thead>
                <tr style={{ textAlign: "left" }}>
                  <th scope="col">{t("logColDate")}</th>
                  <th scope="col">{t("logColAction")}</th>
                  <th scope="col">{t("logColWho")}</th>
                  <th scope="col">IP</th>
                  <th scope="col">{t("logColRef")}</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.id}>
                    <td className="muted" style={{ whiteSpace: "nowrap" }}>
                      {formatearFechaHora(f.en, idioma)}
                    </td>
                    <td className="mono">{f.accion}</td>
                    <td>{t(ACTORES[f.actor])}</td>
                    <td className="mono">{f.ip ?? "—"}</td>
                    <td className="mono">
                      {[f.servidor, f.referencia].filter(Boolean).join(" · ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton onClick={() => void copiar()} disabled={!filas || filas.length === 0}>
          {t("logCopy")}
        </Boton>
        <Boton
          onClick={() =>
            filas && descargarJson(`registro-${id}.json`, registroParaExportar(id, filas))
          }
          disabled={!filas || filas.length === 0}
        >
          {t("logDownload")}
        </Boton>
        <Boton variante="primary" alFinal onClick={() => setAbierto(false)}>
          {t("logClose")}
        </Boton>
      </div>
    </Modal>
  );

  return (
    <section aria-labelledby="log-cuenta-t" style={{ marginTop: 16 }}>
      <h3 id="log-cuenta-t" style={{ fontSize: "var(--fs-md)", margin: "0 0 4px" }}>
        {t("logTitle")}
      </h3>
      <p className="small muted" style={{ margin: "0 0 8px" }}>
        {t("logIntro")}
      </p>
      <Boton onClick={() => void abrir()}>{t("logShow")}</Boton>
      {/* Ventana aparte, fuera de la ficha (así Escape y el foco no se mezclan con los de la ficha). */}
      {abierto && typeof document !== "undefined" ? createPortal(ventana, document.body) : null}
    </section>
  );
}
