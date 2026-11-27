"use client";

/**
 * Bandeja de aprobación: contadores, filtros, lista de publicaciones y detalle de la seleccionada.
 * (Maqueta «Bandeja».) Las publicaciones las propone el agente; aquí una persona las revisa,
 * las edita si hace falta y las aprueba o rechaza. Nada se publica sin esta aprobación.
 */
import { useMemo, useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { IconoAviso } from "@/componentes/ui/Iconos";
import { Pestanas } from "@/componentes/ui/Pestanas";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { TextoNegrita } from "@/componentes/ui/TextoNegrita";
import { MODO_DEMO } from "@/configuracion/demo";
import { useDatos } from "@/datos/fuente";
import { useTexto } from "@/i18n/proveedor";
import { DetallePublicacion, type AlertaBandeja } from "./DetallePublicacion";
import { ListaPublicaciones } from "./ListaPublicaciones";
import { useBandeja } from "./ProveedorBandeja";

/** Pestañas de filtro: pendientes de aprobación, en cola (aprobadas) o todas. */
type Filtro = "pending_approval" | "pending" | "all";

/** Días por debajo de los cuales se avisa de que el token de Instagram está a punto de caducar. */
const AVISO_TOKEN_DIAS = 14;
/** Una semana en milisegundos (contador «publicadas, 7 días»). */
const SEMANA = 7 * 24 * 3_600_000;

export function Bandeja() {
  const t = useTexto();
  const datos = useDatos();
  const { publicaciones, cargando, error, avisos, recargar } = useBandeja();
  const [filtro, setFiltro] = useState<Filtro>("pending_approval");
  const [seleccionId, setSeleccionId] = useState<string | null>(null);
  // La alerta se asocia a la publicación para la que se generó: al cambiar de selección desaparece.
  const [alerta, setAlerta] = useState<(AlertaBandeja & { paraId: string }) | null>(null);
  // Cada vez que cambia este número, el detalle se crea de nuevo con los datos más recientes.
  const [reinicio, setReinicio] = useState(0);
  // «Ahora» se fija al abrir la pantalla (para el contador de la última semana).
  const [ahora] = useState(() => Date.now());

  const visibles = useMemo(
    () => publicaciones.filter((p) => (filtro === "all" ? true : p.estado === filtro)),
    [publicaciones, filtro],
  );
  // La seleccionada es la elegida si sigue visible; si no, la primera de la lista.
  const seleccionada = visibles.find((p) => p.id === seleccionId) ?? visibles[0] ?? null;

  const contar = (estado: string) => publicaciones.filter((p) => p.estado === estado).length;
  const pendientes = contar("pending_approval");
  const publicadasSemana = publicaciones.filter(
    (p) => p.estado === "published" && ahora - Date.parse(p.publicarEn) <= SEMANA,
  ).length;
  const conProblema = contar("failed") + contar("rejected");

  if (cargando && publicaciones.length === 0) {
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  }
  if (error) {
    return (
      <Alerta tipo="err">
        {t("errLoad")}{" "}
        <Boton pequeno onClick={recargar}>
          {t("retry")}
        </Boton>
      </Alerta>
    );
  }

  const alertaVisible = alerta && seleccionada && alerta.paraId === seleccionada.id ? alerta : null;
  const dias = avisos?.tokenCaducaEnDias;

  return (
    <section>
      {/* Se anuncia a los lectores de pantalla cuando cambia el número de pendientes. */}
      <p className="sr-only" role="status">
        {t("liveCount", { n: pendientes })}
      </p>

      {dias != null && dias <= AVISO_TOKEN_DIAS && (
        <Alerta tipo="warn">
          <span className="icono" aria-hidden="true" style={{ display: "inline-block" }}>
            <IconoAviso />
          </span>
          <TextoNegrita texto={t("tokenAlertN", { n: dias })} />
        </Alerta>
      )}

      <div className="grid-stats">
        <Tarjeta className="stat">
          <div className="n">{pendientes}</div>
          <div className="l">{t("statPending")}</div>
        </Tarjeta>
        <Tarjeta className="stat">
          <div className="n">{contar("pending")}</div>
          <div className="l">{t("statQueue")}</div>
        </Tarjeta>
        <Tarjeta className="stat">
          <div className="n">{publicadasSemana}</div>
          <div className="l">{t("statPub")}</div>
        </Tarjeta>
        <Tarjeta className="stat">
          <div className="n">{conProblema}</div>
          <div className="l">{t("statFail")}</div>
        </Tarjeta>
      </div>

      <Pestanas<Filtro>
        etiqueta={t("title_inbox")}
        activa={filtro}
        onCambio={setFiltro}
        pestanas={[
          { valor: "pending_approval", texto: t("tabPending") },
          { valor: "pending", texto: t("tabQueue") },
          { valor: "all", texto: t("tabAll") },
        ]}
      />

      <div className="inbox">
        <Tarjeta className="list">
          <ListaPublicaciones
            publicaciones={visibles}
            seleccionadaId={seleccionada?.id ?? null}
            onSeleccionar={setSeleccionId}
          />
        </Tarjeta>
        <Tarjeta>
          {seleccionada ? (
            <>
              {alertaVisible && (
                <Alerta tipo={alertaVisible.tipo} style={{ margin: "18px 18px 0" }}>
                  {t(alertaVisible.clave)}
                </Alerta>
              )}
              {/* La «key» cambia al elegir otra publicación o al reiniciar: el borrador parte de cero. */}
              <DetallePublicacion
                key={`${seleccionada.id}-${reinicio}`}
                publicacion={seleccionada}
                onAlerta={(a) => setAlerta(a ? { ...a, paraId: seleccionada.id } : null)}
                onReiniciar={() => setReinicio((n) => n + 1)}
                onDevuelta={(id) => {
                  // Se muestra en «Pendientes» para que la persona la vea y pueda corregirla.
                  setFiltro("pending_approval");
                  setSeleccionId(id);
                }}
              />
            </>
          ) : (
            <div className="empty">{t("emptyDetail")}</div>
          )}
        </Tarjeta>
      </div>

      {/* Ayudas del modo demo: para probar un conflicto de versión o una propuesta nueva. */}
      {MODO_DEMO && datos.bandeja.demo && (
        <aside className="mock-only" aria-label={t("demoTitle")}>
          <b>{t("demoTitle")}</b>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Boton
              pequeno
              disabled={!seleccionada || seleccionada.estado !== "pending_approval"}
              onClick={() =>
                seleccionada && datos.bandeja.demo?.simularCambioAjeno(seleccionada.id)
              }
            >
              {t("demoConflict")}
            </Boton>
            <Boton pequeno onClick={() => datos.bandeja.demo?.simularNuevaPropuesta()}>
              {t("demoNew")}
            </Boton>
          </div>
        </aside>
      )}
    </section>
  );
}
