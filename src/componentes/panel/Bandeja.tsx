"use client";

/**
 * Approval inbox: counters, filters, publication list and the selected one's detail.
 * The publications are proposed by the agent; here a person reviews them,
 * edits them if needed and approves or rejects them. Nothing is published without this approval.
 */
import { SelectorServidor } from "@/componentes/panel/SelectorServidor";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { ErrorFuente } from "@/datos/errores";
import { EmpezarAqui } from "./EmpezarAqui";
import { claveDeError } from "@/i18n/errores";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Desplegable } from "@/componentes/ui/Desplegable";
import { IconoChevronSelector } from "@/componentes/ui/Iconos";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Modal } from "@/componentes/ui/Modal";
import { Boton } from "@/componentes/ui/Boton";
import { Pestanas } from "@/componentes/ui/Pestanas";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { IconoAmpliar, IconoReducir } from "@/componentes/ui/Iconos";
import { MODO_DEMO } from "@/configuracion/demo";
import { useDatos } from "@/datos/fuente";
import type { Publicacion } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import {
  CLAVE_ORDEN,
  guardarOrden,
  leerOrden,
  ORDENES,
  ordenar,
  ordenEfectivo,
  type OrdenBandeja,
} from "@/lib/ordenBandeja";
import { MiniaturaPublicacion } from "./MiniaturaPublicacion";
import { DetallePublicacion, type AlertaBandeja } from "./DetallePublicacion";
import { DetalleModulo } from "./DetalleModulo";
import { ListaPublicaciones } from "./ListaPublicaciones";
import { useBandeja } from "./ProveedorBandeja";

/** Filter tabs: pending, queued (approved), published, rejected, failed, all (without the trash) and the trash. */
type Filtro =
  "pending_approval" | "pending" | "published" | "rejected" | "failed" | "all" | "trash";

/** Title of a publication: the first line of its text (or "no text" for STORIES). */
const tituloDe = (p: Publicacion, t: ReturnType<typeof useTexto>) =>
  p.texto?.split("\n")[0] || t("noText", { type: p.medio.tipo });
/** Tabs (and options of the mobile state selector), with their text key. */
const ESTADOS = [
  { valor: "pending_approval", clave: "tabPending" },
  { valor: "pending", clave: "tabQueue" },
  { valor: "published", clave: "tabPublished" },
  { valor: "rejected", clave: "tabRejected" },
  { valor: "failed", clave: "tabFailed" },
  { valor: "all", clave: "tabAll" },
  { valor: "trash", clave: "tabTrash" },
] as const satisfies readonly { valor: Filtro; clave: ClaveTexto }[];

export function Bandeja() {
  const t = useTexto();
  const datos = useDatos();
  const { publicaciones, cargando, error, recargar, quitar } = useBandeja();
  const avisar = useAviso();
  const [filtro, setFiltro] = useState<Filtro>("pending_approval");
  // If the person already changed tab, the account's initial tab (which arrives a moment later) does not move them.
  const pestanaTocada = useRef(false);
  const [seleccionId, setSeleccionId] = useState<string | null>(null);
  // "Empty the trash" window.
  const [vaciando, setVaciando] = useState(false);
  // The alert is tied to the publication it was generated for: on changing selection it disappears.
  const [alerta, setAlerta] = useState<(AlertaBandeja & { paraId: string }) | null>(null);
  // Each time this number changes, the detail is created anew with the latest data.
  const [reinicio, setReinicio] = useState(0);
  // "Now" is fixed when the screen opens (for the last-week counter).
  const [ahora] = useState(() => Date.now());

  // List order (remembered in this browser) and the mobile selection sheet.
  const [orden, setOrden] = useState<OrdenBandeja>(leerOrden);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  // Expanded view (desktop only): the publication full screen to review the photo large.
  const [ampliada, setAmpliada] = useState(false);
  const hoja = useRef<HTMLDivElement>(null);
  const botonSelector = useRef<HTMLButtonElement>(null);
  // List order at the previous paint: if the chosen one leaves the view (approved, rejected…),
  // it moves to the one occupying its place (the next) and not to the first.
  const [idsAnteriores, setIdsAnteriores] = useState<string[]>([]);

  // What is in the trash does not count in any other tab nor in the counters.
  const activas = useMemo(() => publicaciones.filter((p) => !p.enPapelera), [publicaciones]);
  const enPapelera = useMemo(() => publicaciones.filter((p) => p.enPapelera), [publicaciones]);
  const ordenAplicado = ordenEfectivo(orden, filtro);
  const visibles = useMemo(() => {
    const base =
      filtro === "trash"
        ? enPapelera
        : activas.filter((p) => (filtro === "all" ? true : p.estado === filtro));
    return ordenar(base, ordenAplicado);
  }, [activas, enPapelera, filtro, ordenAplicado]);
  const idsVisibles = visibles.map((p) => p.id);
  const idsClave = idsVisibles.join(",");
  const resuelta = (() => {
    if (seleccionId && idsVisibles.includes(seleccionId)) return seleccionId;
    const i = seleccionId ? idsAnteriores.indexOf(seleccionId) : -1;
    return idsVisibles[i >= 0 ? Math.min(i, idsVisibles.length - 1) : 0] ?? null;
  })();
  // The resolved selection and current order are stored (React pattern: adjust state while painting).
  if (resuelta !== seleccionId) setSeleccionId(resuelta);
  if (idsAnteriores.join(",") !== idsClave) setIdsAnteriores(idsVisibles);
  const seleccionada = visibles.find((p) => p.id === resuelta) ?? null;
  const posicion = seleccionada ? idsVisibles.indexOf(seleccionada.id) : -1;

  // Inbox on the account: the order and initial tab chosen in Preferences.
  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then(({ bandeja }) => {
        if (!activo) return;
        setOrden(bandeja.orden);
        guardarOrden(bandeja.orden);
        if (!pestanaTocada.current) {
          setFiltro(bandeja.pestanaInicial);
          setSeleccionId(null);
          setIdsAnteriores([]);
        }
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

  const cambiarFiltro = (f: Filtro) => {
    pestanaTocada.current = true;
    setFiltro(f);
    setSeleccionId(null);
    setIdsAnteriores([]);
  };
  const cambiarOrden = (o: OrdenBandeja) => {
    setOrden(o);
    guardarOrden(o);
    datos.ajustes.guardar({ bandeja: { orden: o } }).catch(() => undefined);
  };
  /** Closes the sheet and returns focus to the button that opened it. */
  const cerrarHoja = useCallback((devolverFoco = true) => {
    setHojaAbierta(false);
    if (devolverFoco) botonSelector.current?.focus();
  }, []);
  /** On mobile the sheet is a fixed piece at the bottom: on opening a dropdown it grows just enough to be seen whole. */
  const ajustarHoja = useCallback(() => {
    const h = hoja.current;
    if (!h) return;
    h.style.minHeight = "";
    if (getComputedStyle(h).position !== "fixed") return;
    const lista = h.querySelector<HTMLElement>(".dd-list");
    if (!lista) return;
    const necesita = lista.getBoundingClientRect().bottom - h.getBoundingClientRect().top + 12;
    h.style.minHeight = `${Math.min(Math.ceil(necesita), window.innerHeight - 8)}px`;
  }, []);
  const alAbrirDesplegable = useCallback(
    (abierto: boolean) => {
      // Waits for the dropdown to be painted to measure it.
      if (abierto) requestAnimationFrame(ajustarHoja);
      else if (hoja.current) hoja.current.style.minHeight = "";
    },
    [ajustarHoja],
  );
  const ir = (id: string) => setSeleccionId(id);

  // Expanded view: Escape closes it (unless a window is on top, which keeps its own Escape) and the
  // background does not scroll. The detail is NOT remounted: so what is being typed is not lost.
  useEffect(() => {
    if (!ampliada) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector(".modal-bg"))
        setAmpliada(false);
    };
    document.addEventListener("keydown", alPulsar);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", alPulsar);
      document.body.style.overflow = antes;
    };
  }, [ampliada]);

  // With the sheet open: focus moves to the chosen publication and Escape closes it.
  useEffect(() => {
    if (!hojaAbierta) return;
    const activa = hoja.current?.querySelector<HTMLElement>(".item.active");
    activa?.scrollIntoView?.({ block: "center" });
    activa?.focus();
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) cerrarHoja(); // an open dropdown keeps its Escape
    };
    document.addEventListener("keydown", alPulsar);
    return () => document.removeEventListener("keydown", alPulsar);
  }, [hojaAbierta, cerrarHoja]);

  const contar = (estado: string) => activas.filter((p) => p.estado === estado).length;
  /** "Text (n)"; no number if there is nothing. */
  const conCuenta = (texto: string, n: number) => (n > 0 ? `${texto} (${n})` : texto);
  const nombreEstado = t(ESTADOS.find((e) => e.valor === filtro)?.clave ?? "tabPending");
  const posicionTexto =
    posicion >= 0
      ? `${nombreEstado} · ${posicion + 1} ${t("pkOf")} ${idsVisibles.length}`
      : nombreEstado;
  const cuentaDe = (f: Filtro) =>
    f === "trash" ? enPapelera.length : f === "all" ? activas.length : contar(f);
  const pendientes = contar("pending_approval");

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

  const alertaVisible = alerta && seleccionada && alerta.paraId === seleccionada.id ? alerta : null;

  return (
    <section>
      {/* Server selector: it decides which server everything seen below belongs to. */}
      <SelectorServidor categoria="social" />
      {/* Announced to screen readers when the number of pending changes. */}
      <p className="sr-only" role="status">
        {t("liveCount", { n: pendientes })}
      </p>

      <Pestanas<Filtro>
        etiqueta={t("title_inbox")}
        activa={filtro}
        onCambio={cambiarFiltro}
        pestanas={ESTADOS.map(({ valor, clave }) => ({
          valor,
          texto: conCuenta(t(clave), cuentaDe(valor)),
        }))}
      />

      {/* In the trash: "Empty" deletes for good everything there is. */}
      {filtro === "trash" && enPapelera.length > 0 && (
        <div style={{ display: "flex", justifyContent: "flex-end", margin: "0 0 8px" }}>
          <Boton pequeno variante="danger" onClick={() => setVaciando(true)}>
            {t("emptyTrashBtn")}
          </Boton>
        </div>
      )}

      <div className="inbox">
        {/* Mobile/tablet only (CSS): fixed bar with the current publication; opens the sheet with the list. */}
        <div className="picker">
          <button
            type="button"
            className="picker-nav"
            aria-label={t("pkPrev")}
            disabled={posicion <= 0}
            onClick={() => ir(idsVisibles[posicion - 1] as string)}
          >
            ‹
          </button>
          <button
            ref={botonSelector}
            type="button"
            className="picker-main"
            aria-label={t("pkChoose", { pos: posicionTexto })}
            aria-expanded={hojaAbierta}
            aria-haspopup="dialog"
            aria-controls="hoja-publicaciones"
            onClick={() => (hojaAbierta ? cerrarHoja() : setHojaAbierta(true))}
          >
            {seleccionada ? (
              <MiniaturaPublicacion publicacion={seleccionada} className="thumb sm" />
            ) : (
              <span className="thumb sm" aria-hidden="true" />
            )}
            <span className="pk-txt">
              <span className="pk-state muted small">{posicionTexto}</span>
              <span className="pk-title">
                {seleccionada ? tituloDe(seleccionada, t) : t("emptyList")}
              </span>
            </span>
            <IconoChevronSelector />
          </button>
          <button
            type="button"
            className="picker-nav"
            aria-label={t("pkNext")}
            disabled={posicion < 0 || posicion >= idsVisibles.length - 1}
            onClick={() => ir(idsVisibles[posicion + 1] as string)}
          >
            ›
          </button>
        </div>
        {hojaAbierta && (
          <div className="list-velo open" onClick={() => cerrarHoja()} aria-hidden="true" />
        )}
        <div
          ref={hoja}
          id="hoja-publicaciones"
          className={`list-sheet ${hojaAbierta ? "open" : ""}`.trim()}
          role={hojaAbierta ? "dialog" : undefined}
          aria-label={hojaAbierta ? t("pkChoose", { pos: posicionTexto }) : undefined}
        >
          <div className="sheet-head">
            <b className="sheet-title">{`${nombreEstado} (${idsVisibles.length})`}</b>
            <button type="button" className="btn sm sheet-close" onClick={() => cerrarHoja()}>
              {t("pkClose")}
            </button>
            <Desplegable<Filtro>
              className="sheet-ctl sheet-state"
              etiqueta={t("pkState")}
              valor={filtro}
              opciones={ESTADOS.map(({ valor, clave }) => ({
                valor,
                texto: conCuenta(t(clave), cuentaDe(valor)),
              }))}
              onCambio={cambiarFiltro}
              onAbrir={alAbrirDesplegable}
            />
            <Desplegable<OrdenBandeja>
              className="sheet-ctl"
              etiqueta={t("sortBy")}
              valor={orden}
              opciones={ORDENES.map((o) => ({ valor: o, texto: t(CLAVE_ORDEN[o]) }))}
              onCambio={cambiarOrden}
              onAbrir={alAbrirDesplegable}
            />
          </div>
          <Tarjeta className="list">
            <ListaPublicaciones
              publicaciones={visibles}
              seleccionadaId={seleccionada?.id ?? null}
              orden={ordenAplicado}
              ahora={ahora}
              onSeleccionar={(id) => {
                ir(id);
                cerrarHoja(false);
              }}
              textoVacio={
                filtro === "trash"
                  ? t("emptyTrash")
                  : filtro === "published"
                    ? t("emptyPublished")
                    : filtro === "rejected"
                      ? t("emptyRejected")
                      : filtro === "failed"
                        ? t("emptyFailed")
                        : undefined
              }
            />
          </Tarjeta>
        </div>
        <Tarjeta
          className={`detalle-card ${ampliada ? "ampliada" : ""}`.trim()}
          {...(ampliada
            ? { role: "dialog", "aria-modal": true, "aria-label": t("fullLabel") }
            : {})}
        >
          {seleccionada ? (
            <>
              {/* Desktop only (CSS): expand the publication to full screen. */}
              <div className="detalle-barra">
                <button
                  type="button"
                  className="btn sm detalle-ampliar"
                  aria-expanded={ampliada}
                  aria-label={t(ampliada ? "fullExit" : "fullEnter")}
                  title={t(ampliada ? "fullExit" : "fullEnter")}
                  onClick={() => setAmpliada(!ampliada)}
                >
                  {ampliada ? <IconoReducir /> : <IconoAmpliar />}
                  {ampliada && <span>{t("fullExit")}</span>}
                </button>
              </div>
              {alertaVisible && (
                <Alerta tipo={alertaVisible.tipo} style={{ margin: "18px 18px 0" }}>
                  {t(alertaVisible.clave)}
                </Alerta>
              )}
              {/* The "key" changes on choosing another publication or on resetting: the draft starts from scratch. */}
              {seleccionada.modulo === "webhook" || seleccionada.modulo === "email" ? (
                <DetalleModulo
                  key={`${seleccionada.id}-${reinicio}`}
                  publicacion={seleccionada}
                  onAlerta={(a) => setAlerta(a ? { ...a, paraId: seleccionada.id } : null)}
                  onReiniciar={() => setReinicio((n) => n + 1)}
                />
              ) : (
                <DetallePublicacion
                  key={`${seleccionada.id}-${reinicio}`}
                  publicacion={seleccionada}
                  onAlerta={(a) => setAlerta(a ? { ...a, paraId: seleccionada.id } : null)}
                  onReiniciar={() => setReinicio((n) => n + 1)}
                  onRestaurada={(restaurada) => {
                    // It goes to the tab it belongs to: pending, published, rejected, failed or all.
                    setFiltro(
                      restaurada.estado === "pending_approval" ||
                        restaurada.estado === "published" ||
                        restaurada.estado === "rejected" ||
                        restaurada.estado === "failed"
                        ? restaurada.estado
                        : "all",
                    );
                    setSeleccionId(restaurada.id);
                  }}
                  onDevuelta={(id) => {
                    // It is shown in "Pending" so the person sees it and can correct it.
                    setFiltro("pending_approval");
                    setSeleccionId(id);
                  }}
                />
              )}
            </>
          ) : (
            <div className="empty">{t("emptyDetail")}</div>
          )}
        </Tarjeta>
      </div>

      <Modal abierto={vaciando} titulo={t("emptyTrashTitle")} onCerrar={() => setVaciando(false)}>
        <p className="small">{t("emptyTrashText", { n: enPapelera.length })}</p>
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton onClick={() => setVaciando(false)}>{t("cancel")}</Boton>
          <Boton
            variante="danger"
            alFinal
            onClick={async () => {
              try {
                const ids = enPapelera.map((p) => p.id);
                await datos.bandeja.vaciarPapelera();
                ids.forEach(quitar);
                avisar(t("emptiedToast"));
              } catch (err) {
                avisar(t(claveDeError(err)));
              } finally {
                setVaciando(false);
              }
            }}
          >
            {t("emptyTrashBtn")}
          </Boton>
        </div>
      </Modal>

      {/* Demo-mode helpers: to try a version conflict or a new proposal. */}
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
