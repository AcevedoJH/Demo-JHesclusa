"use client";

/**
 * Bandeja de aprobación: contadores, filtros, lista de publicaciones y detalle de la seleccionada.
 * (Maqueta «Bandeja».) Las publicaciones las propone el agente; aquí una persona las revisa,
 * las edita si hace falta y las aprueba o rechaza. Nada se publica sin esta aprobación.
 */
import { SelectorServidor } from "@/componentes/panel/SelectorServidor";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { claveDeError } from "@/i18n/errores";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Desplegable } from "@/componentes/ui/Desplegable";
import { IconoChevronSelector } from "@/componentes/ui/Iconos";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Modal } from "@/componentes/ui/Modal";
import { Boton } from "@/componentes/ui/Boton";
import { IconoAviso } from "@/componentes/ui/Iconos";
import { Pestanas } from "@/componentes/ui/Pestanas";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { IconoAmpliar, IconoReducir } from "@/componentes/ui/Iconos";
import { TextoNegrita } from "@/componentes/ui/TextoNegrita";
import { MODO_DEMO } from "@/configuracion/demo";
import { useDatos } from "@/datos/fuente";
import type { Publicacion } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import {
  guardarOrden,
  leerOrden,
  ORDENES,
  ordenar,
  ordenEfectivo,
  type OrdenBandeja,
} from "@/lib/ordenBandeja";
import { MiniaturaPublicacion } from "./MiniaturaPublicacion";
import { DetallePublicacion, type AlertaBandeja } from "./DetallePublicacion";
import { ListaPublicaciones } from "./ListaPublicaciones";
import { useBandeja } from "./ProveedorBandeja";

/** Pestañas de filtro: pendientes, en cola (aprobadas), publicadas, rechazadas, fallidas, todas (sin la papelera) y la papelera. */
type Filtro =
  "pending_approval" | "pending" | "published" | "rejected" | "failed" | "all" | "trash";

/** Días por debajo de los cuales se avisa de que el token de Instagram está a punto de caducar. */
const AVISO_TOKEN_DIAS = 14;
/** Por debajo de estos días el aviso pasa a rojo. */
const AVISO_TOKEN_URGENTE_DIAS = 3;
/** Texto de cada orden. */
const CLAVE_ORDEN = {
  auto: "sortAuto",
  publish_asc: "sortPubAsc",
  publish_desc: "sortPubDesc",
  created_desc: "sortNewDesc",
  created_asc: "sortNewAsc",
} as const satisfies Record<OrdenBandeja, ClaveTexto>;
/** Título de una publicación: la primera línea de su texto (o «sin texto» para las STORIES). */
const tituloDe = (p: Publicacion, t: ReturnType<typeof useTexto>) =>
  p.texto?.split("\n")[0] || t("noText", { type: p.medio.tipo });
/** Pestañas (y opciones del selector de estado del móvil), con la clave de su texto. */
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
  const { publicaciones, cargando, error, avisos, recargar, quitar } = useBandeja();
  const avisar = useAviso();
  const [filtro, setFiltro] = useState<Filtro>("pending_approval");
  const [seleccionId, setSeleccionId] = useState<string | null>(null);
  // Ventana de «Vaciar la papelera».
  const [vaciando, setVaciando] = useState(false);
  // La alerta se asocia a la publicación para la que se generó: al cambiar de selección desaparece.
  const [alerta, setAlerta] = useState<(AlertaBandeja & { paraId: string }) | null>(null);
  // Cada vez que cambia este número, el detalle se crea de nuevo con los datos más recientes.
  const [reinicio, setReinicio] = useState(0);
  // «Ahora» se fija al abrir la pantalla (para el contador de la última semana).
  const [ahora] = useState(() => Date.now());

  // Orden de la lista (se recuerda en este navegador) y hoja de selección del móvil.
  const [orden, setOrden] = useState<OrdenBandeja>(leerOrden);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  // Vista ampliada (solo escritorio): la publicación a pantalla completa para revisar la foto en grande.
  const [ampliada, setAmpliada] = useState(false);
  const hoja = useRef<HTMLDivElement>(null);
  const botonSelector = useRef<HTMLButtonElement>(null);
  // Orden de la lista en el pintado anterior: si la elegida sale de la vista (aprobada, rechazada…),
  // se pasa a la que ocupa su sitio (la siguiente) y no a la primera.
  const [idsAnteriores, setIdsAnteriores] = useState<string[]>([]);

  // Lo que está en la papelera no cuenta en ninguna otra pestaña ni en los contadores.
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
  // Se guardan la selección resuelta y el orden actual (patrón de React: ajustar estado al pintar).
  if (resuelta !== seleccionId) setSeleccionId(resuelta);
  if (idsAnteriores.join(",") !== idsClave) setIdsAnteriores(idsVisibles);
  const seleccionada = visibles.find((p) => p.id === resuelta) ?? null;
  const posicion = seleccionada ? idsVisibles.indexOf(seleccionada.id) : -1;

  const cambiarFiltro = (f: Filtro) => {
    setFiltro(f);
    setSeleccionId(null);
    setIdsAnteriores([]);
  };
  const cambiarOrden = (o: OrdenBandeja) => {
    setOrden(o);
    guardarOrden(o);
  };
  /** Cierra la hoja y devuelve el foco al botón que la abrió. */
  const cerrarHoja = useCallback((devolverFoco = true) => {
    setHojaAbierta(false);
    if (devolverFoco) botonSelector.current?.focus();
  }, []);
  /** En el móvil la hoja es una pieza fija abajo: al abrir un desplegable crece lo justo para que se vea entero. */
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
      // Espera a que el desplegable esté pintado para medirlo.
      if (abierto) requestAnimationFrame(ajustarHoja);
      else if (hoja.current) hoja.current.style.minHeight = "";
    },
    [ajustarHoja],
  );
  const ir = (id: string) => setSeleccionId(id);

  // Vista ampliada: Escape la cierra (salvo que haya una ventana encima, que se queda con su Escape) y el
  // fondo no se desplaza. El detalle NO se vuelve a montar: así no se pierde lo que se esté escribiendo.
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

  // Con la hoja abierta: el foco pasa a la publicación elegida y Escape la cierra.
  useEffect(() => {
    if (!hojaAbierta) return;
    const activa = hoja.current?.querySelector<HTMLElement>(".item.active");
    activa?.scrollIntoView?.({ block: "center" });
    activa?.focus();
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) cerrarHoja(); // un desplegable abierto se queda con su Escape
    };
    document.addEventListener("keydown", alPulsar);
    return () => document.removeEventListener("keydown", alPulsar);
  }, [hojaAbierta, cerrarHoja]);

  const contar = (estado: string) => activas.filter((p) => p.estado === estado).length;
  /** «Texto (n)»; sin número si no hay nada. */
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
  if (error) return <ErrorCarga mensaje="errLoad" error={error} onReintentar={recargar} />;

  const alertaVisible = alerta && seleccionada && alerta.paraId === seleccionada.id ? alerta : null;
  const dias = avisos?.tokenCaducaEnDias;

  return (
    <section>
      {/* Selector de servidor (ADR-030): decide de qué servidor es todo lo que se ve debajo. */}
      <SelectorServidor categoria="social" />
      {/* Se anuncia a los lectores de pantalla cuando cambia el número de pendientes. */}
      <p className="sr-only" role="status">
        {t("liveCount", { n: pendientes })}
      </p>

      {/* Token de Instagram: sin fecha anotada (no se puede avisar), caducado o a punto de caducar. */}
      {avisos?.tokenSinFecha && (
        <Alerta tipo="warn">
          <span className="icono" aria-hidden="true" style={{ display: "inline-block" }}>
            <IconoAviso />
          </span>
          <TextoNegrita texto={t("tokenNoDate")} />
        </Alerta>
      )}
      {dias != null && dias <= AVISO_TOKEN_DIAS && (
        <Alerta tipo={dias <= AVISO_TOKEN_URGENTE_DIAS ? "err" : "warn"}>
          <span className="icono" aria-hidden="true" style={{ display: "inline-block" }}>
            <IconoAviso />
          </span>
          <TextoNegrita texto={t(dias === 0 ? "tokenExpired" : "tokenAlertN", { n: dias })} />
        </Alerta>
      )}

      <Pestanas<Filtro>
        etiqueta={t("title_inbox")}
        activa={filtro}
        onCambio={cambiarFiltro}
        pestanas={ESTADOS.map(({ valor, clave }) => ({
          valor,
          texto: conCuenta(t(clave), cuentaDe(valor)),
        }))}
      />

      {/* En la papelera: «Vaciar» elimina para siempre todo lo que hay. */}
      {filtro === "trash" && enPapelera.length > 0 && (
        <div style={{ display: "flex", justifyContent: "flex-end", margin: "0 0 8px" }}>
          <Boton pequeno variante="danger" onClick={() => setVaciando(true)}>
            {t("emptyTrashBtn")}
          </Boton>
        </div>
      )}

      <div className="inbox">
        {/* Solo móvil/tableta (CSS): barra fija con la publicación actual; abre la hoja con la lista. */}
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
              {/* Solo escritorio (CSS): ampliar la publicación a pantalla completa. */}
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
              {/* La «key» cambia al elegir otra publicación o al reiniciar: el borrador parte de cero. */}
              <DetallePublicacion
                key={`${seleccionada.id}-${reinicio}`}
                publicacion={seleccionada}
                onAlerta={(a) => setAlerta(a ? { ...a, paraId: seleccionada.id } : null)}
                onReiniciar={() => setReinicio((n) => n + 1)}
                onRestaurada={(restaurada) => {
                  // Se va a la pestaña que le corresponde: pendientes, publicadas, rechazadas, fallidas o todas.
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
