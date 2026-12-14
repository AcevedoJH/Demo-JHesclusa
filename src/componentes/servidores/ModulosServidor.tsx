"use client";

/**
 * Pestaña «Módulos» de un servidor MULTIUSO (F6 · 6.4): la persona activa los módulos que necesita y rellena sus datos.
 * El formulario de cada módulo SE GENERA desde el esquema que manda el MCP (`GET /servers/:id/modules`): ni el panel ni
 * el navegador conocen los campos de antemano, así que un módulo nuevo del MCP aparece aquí sin tocar el panel.
 *
 * SECRETOS: un campo secreto nunca trae valor. Se muestra «Guardado» y el campo queda vacío; si se deja vacío se
 * CONSERVA el que hay, y si se escribe algo REEMPLAZA al anterior. Solo se envía lo que la persona ha tocado.
 * Un módulo ya activado no se puede «vaciar» a medias: o se guarda con sus datos o se desactiva (borra credenciales).
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Desplegable } from "@/componentes/ui/Desplegable";
import { Campo } from "@/componentes/ui/Campo";
import { CampoSecreto } from "@/componentes/ui/CampoSecreto";
import { Casilla } from "@/componentes/ui/Casilla";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { SelectorSegmentado } from "@/componentes/ui/SelectorSegmentado";
import { ModalConfirmar } from "@/componentes/ui/ModalConfirmar";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { CampoModulo, ModuloServidor, ValoresModulo } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import { usePreferencias } from "@/i18n/proveedor";
import {
  aCambiosIg,
  BloqueCaducidadIg,
  caducidadIgValida,
  estadoInicialIg,
  type EstadoCaducidadIg,
} from "./CaducidadToken";

type Texto = string | boolean;

/** Texto de un error de validación del MCP: dice QUÉ campo y, si se sabe, POR QUÉ (nunca el valor escrito). */
const MOTIVOS: Record<
  string,
  "modFieldRequired" | "modFieldFormat" | "modNoMessages" | "modTelegramAuth" | "modCannotDetect"
> = {
  required: "modFieldRequired",
  invalid_format: "modFieldFormat",
  no_messages: "modNoMessages",
  telegram_auth: "modTelegramAuth",
  cannot_detect: "modCannotDetect",
};

/** Un módulo: su ficha y su formulario. Vive con su propio estado (lo escrito se descarta al recargar). */
function TarjetaModulo({
  servidorId,
  modulo,
  onCambio,
  onCancelar,
  onGuardado,
}: {
  servidorId: string;
  modulo: ModuloServidor;
  onCambio: (m: ModuloServidor | null) => void;
  /** Se llama tras guardar con éxito (la página lleva a la persona a ver las herramientas ya activas). */
  onGuardado?: () => void;
  /** «Cancelar»: descarta lo escrito y sale de esta configuración (la página vuelve al resumen del servidor). */
  onCancelar?: () => void;
}) {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  // Solo lo que la persona toca: así un secreto sin tocar no se reenvía ni se pierde.
  const [tocados, setTocados] = useState<Record<string, Texto>>({});
  const [error, setError] = useState<{ texto: string; campo?: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [quitando, setQuitando] = useState(false);
  // Solo en el módulo de Instagram: caducidad de su token (se carga con los datos del servidor).
  const esInstagram = modulo.id === "instagram";
  const [caducidad, setCaducidad] = useState<EstadoCaducidadIg | null>(null);
  useEffect(() => {
    if (!esInstagram) return;
    let activo = true;
    datos.servidores
      .obtener(servidorId)
      .then((s) => activo && setCaducidad(estadoInicialIg(s)))
      .catch(() => activo && setCaducidad(estadoInicialIg()));
    return () => {
      activo = false;
    };
  }, [datos, esInstagram, servidorId]);
  // Campo cuya ayuda («Detectar mi chat») se está ejecutando.
  const [accionando, setAccionando] = useState<string | null>(null);

  // Canales alternativos (p. ej. Telegram / ntfy): si el módulo trae campos con grupo, se elige UNO y solo se enseñan
  // sus campos, para que no parezca que hay que rellenarlos todos. Se empieza por el que ya tiene datos guardados.
  const grupos = modulo.campos.reduce<{ id: string; etiqueta: string }[]>(
    (lista, c) =>
      c.grupo && !lista.some((g) => g.id === c.grupo!.id) ? [...lista, c.grupo] : lista,
    [],
  );
  const [grupoElegido, setGrupoElegido] = useState<string | null>(
    grupos.find((g) => modulo.campos.some((c) => c.grupo?.id === g.id && (c.guardado || c.valor)))
      ?.id ??
      grupos[0]?.id ??
      null,
  );
  // Campos que se ven ahora: los sin grupo (siempre) y los del grupo elegido.
  const visibles = modulo.campos.filter((c) => !c.grupo || c.grupo.id === grupoElegido);

  const valorDe = (nombre: string, inicial: string | number | boolean | null): Texto =>
    nombre in tocados
      ? tocados[nombre]!
      : typeof inicial === "number"
        ? String(inicial)
        : (inicial ?? "");

  /** Convierte un fallo del servidor en el mensaje que se enseña, señalando el campo y el motivo. */
  function errorDe(err: unknown): { texto: string; campo?: string } {
    if (err instanceof ErrorFuente && err.codigo === "validacion") {
      const campo = modulo.campos.find((c) => c.nombre === err.detalle.campo);
      const clave = MOTIVOS[err.detalle.motivo ?? ""] ?? "modFieldInvalid";
      return {
        texto: t(clave, { campo: campo?.etiqueta ?? "" }),
        ...(campo ? { campo: campo.nombre } : {}),
      };
    }
    return { texto: t(claveDeError(err)) };
  }

  /** Ayuda junto a un campo (p. ej. «Detectar mi chat»): usa lo escrito, rellena el campo y no guarda nada. */
  async function ejecutarAccion(c: CampoModulo) {
    if (!c.accion || accionando !== null) return;
    setError(null);
    setAccionando(c.nombre);
    try {
      const valores: ValoresModulo = {};
      for (const v of visibles) {
        if (v.nombre === c.nombre || !(v.nombre in tocados)) continue;
        const x = tocados[v.nombre]!;
        if (x === "") continue;
        valores[v.nombre] = x;
      }
      const r = await datos.servidores.ejecutarAccionModulo(
        servidorId,
        modulo.id,
        c.accion.id,
        valores,
        idioma,
      );
      const nuevo = r["chat_id"] ?? Object.values(r)[0];
      if (nuevo !== undefined) setTocados((antes) => ({ ...antes, [c.nombre]: nuevo }));
      avisar(t("modChatDetected", { nombre: r["name"] ?? "" }));
    } catch (err) {
      setError(errorDe(err));
    } finally {
      setAccionando(null);
    }
  }

  /** Botón del módulo (p. ej. «Enviar aviso de prueba»): usa lo YA guardado, no lo escrito en el formulario. */
  async function ejecutarBoton(id: string) {
    if (accionando !== null) return;
    setError(null);
    setAccionando(`boton:${id}`);
    try {
      const r = await datos.servidores.ejecutarAccionModulo(servidorId, modulo.id, id, {}, idioma);
      const canales = (r["sent"] ?? "").split(",").filter((x) => x !== "");
      const fallidos = (r["failed"] ?? "").split(",").filter((x) => x !== "");
      avisar(
        t(fallidos.length > 0 ? "modTestPartial" : "modTestSent", {
          canales: canales.join(", "),
          fallidos: fallidos.join(", "),
        }),
      );
    } catch (err) {
      setError(errorDe(err));
    } finally {
      setAccionando(null);
    }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    if (esInstagram && caducidad && !caducidadIgValida(caducidad)) return;
    // Solo se envían los campos tocados (y, en un módulo nuevo, los que tengan valor).
    const valores: ValoresModulo = {};
    // Solo se envía lo del canal que se está viendo: lo escrito en otro canal y abandonado no se guarda.
    for (const c of visibles) {
      if (!(c.nombre in tocados)) continue;
      const v = tocados[c.nombre]!;
      if (c.secreto && v === "") continue; // vacío = conservar el guardado
      valores[c.nombre] = c.tipo === "numero" && typeof v === "string" ? Number(v) : v;
    }
    setError(null);
    setEnviando(true);
    try {
      onCambio(
        await datos.servidores.guardarModulo(
          servidorId,
          modulo.id,
          valores,
          idioma,
          esInstagram && caducidad ? aCambiosIg(caducidad) : undefined,
        ),
      );
      setTocados({});
      avisar(t("modSaved"));
      onGuardado?.();
    } catch (err) {
      setError(errorDe(err));
    } finally {
      setEnviando(false);
    }
  }

  async function quitar() {
    setQuitando(false);
    setEnviando(true);
    try {
      await datos.servidores.quitarModulo(servidorId, modulo.id);
      onCambio(null);
      avisar(t("modRemoved"));
    } catch (err) {
      setError({ texto: t(claveDeError(err)) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tarjeta relleno style={{ marginBottom: 16 }}>
      <form onSubmit={guardar} noValidate aria-label={modulo.nombre}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <div>
            <b>{modulo.nombre}</b>{" "}
            <Etiqueta estado={modulo.activado ? "online" : "pending"}>
              {t(modulo.activado ? "modActive" : "modInactive")}
            </Etiqueta>
            <div className="muted small">{modulo.descripcion}</div>
          </div>
        </div>
        {grupos.length > 1 && (
          <div style={{ marginTop: 10 }}>
            <p className="small" style={{ margin: "0 0 6px" }}>
              <b>{t("modChannel")}</b> <span className="muted">{t("modChannelHint")}</span>
            </p>
            <SelectorSegmentado
              etiquetaGrupo={t("modChannel")}
              valor={grupoElegido ?? ""}
              onCambio={(v) => {
                setGrupoElegido(v);
                setError(null);
              }}
              opciones={grupos.map((g) => ({
                valor: g.id,
                contenido: g.etiqueta,
                etiqueta: g.etiqueta,
              }))}
            />
          </div>
        )}
        <div className="form" style={{ marginTop: 10 }}>
          {visibles.map((c) => {
            const falla = error?.campo === c.nombre ? error.texto : undefined;
            if (c.secreto)
              return (
                <CampoSecreto
                  key={c.nombre}
                  etiqueta={c.etiqueta}
                  autoComplete="off"
                  maxLength={c.max ?? undefined}
                  placeholder={c.guardado ? t("modSecretStoredPh") : ""}
                  ayuda={c.guardado ? t("modSecretStored") : undefined}
                  value={String(valorDe(c.nombre, null))}
                  onChange={(e) => setTocados({ ...tocados, [c.nombre]: e.target.value })}
                />
              );
            if (c.tipo === "booleano")
              return (
                <Casilla
                  key={c.nombre}
                  checked={valorDe(c.nombre, c.valor) === true}
                  onChange={(e) => setTocados({ ...tocados, [c.nombre]: e.target.checked })}
                >
                  {c.etiqueta}
                </Casilla>
              );
            return (
              <div key={c.nombre}>
                <Campo
                  etiqueta={c.etiqueta}
                  type={c.tipo === "url" ? "url" : c.tipo === "numero" ? "number" : "text"}
                  autoComplete="off"
                  maxLength={c.tipo === "numero" ? undefined : (c.max ?? undefined)}
                  max={c.tipo === "numero" ? (c.max ?? undefined) : undefined}
                  ayuda={c.hostPermitido ? t("modHostOnly", { host: c.hostPermitido }) : undefined}
                  error={falla}
                  value={String(valorDe(c.nombre, c.valor))}
                  onChange={(e) => setTocados({ ...tocados, [c.nombre]: e.target.value })}
                />
                {c.accion && (
                  <div style={{ marginTop: 6 }}>
                    <Boton
                      type="button"
                      pequeno
                      disabled={accionando !== null || enviando}
                      onClick={() => void ejecutarAccion(c)}
                    >
                      {accionando === c.nombre ? t("cargando") : c.accion.etiqueta}
                    </Boton>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {esInstagram && caducidad && (
          <div style={{ marginTop: 10 }}>
            <BloqueCaducidadIg
              id={`mod-cad-${servidorId}`}
              valor={caducidad}
              onChange={setCaducidad}
              deshabilitado={enviando}
            />
          </div>
        )}
        <p className="small" style={{ margin: "10px 0 0" }}>
          <b>{t("modTools")}</b>{" "}
          <span className="mono small">{modulo.herramientas.map((h) => h.nombre).join(", ")}</span>
        </p>
        {error && !error.campo && (
          <Alerta tipo="err" style={{ marginTop: 10 }}>
            {error.texto}
          </Alerta>
        )}
        {error?.campo && (
          <Alerta tipo="err" style={{ marginTop: 10 }}>
            {error.texto}
          </Alerta>
        )}
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          {modulo.activado && (
            <Boton
              type="button"
              variante="danger"
              disabled={enviando}
              onClick={() => setQuitando(true)}
            >
              {t("modDeactivate")}
            </Boton>
          )}
          {modulo.activado &&
            modulo.botones.map((b) => (
              <Boton
                key={b.id}
                type="button"
                disabled={accionando !== null || enviando}
                onClick={() => void ejecutarBoton(b.id)}
              >
                {accionando === `boton:${b.id}` ? t("cargando") : b.etiqueta}
              </Boton>
            ))}
          <Boton
            type="button"
            alFinal
            disabled={enviando}
            onClick={() => {
              // Nada de lo escrito se guarda: se vacía el formulario y se sale.
              setTocados({});
              setError(null);
              onCancelar?.();
            }}
          >
            {t("cancel")}
          </Boton>
          <Boton type="submit" variante="primary" disabled={enviando}>
            {t(modulo.activado ? "modSave" : "modSaveActivate")}
          </Boton>
        </div>
      </form>
      <ModalConfirmar
        abierto={quitando}
        titulo={t("modDeactivateTitle", { modulo: modulo.nombre })}
        textoAccion={t("modDeactivate")}
        conCasilla={false}
        onCerrar={() => setQuitando(false)}
        onConfirmar={() => void quitar()}
      >
        <p>{t("modDeactivateBody")}</p>
      </ModalConfirmar>
    </Tarjeta>
  );
}

export function ModulosServidor({
  servidorId,
  soloModulo,
  onCancelar,
  onGuardado,
}: {
  servidorId: string;
  /** Si se indica, solo se muestra la función elegida al crear el servidor (un servidor = una función). */
  soloModulo?: string;
  /** Qué hacer al pulsar «Cancelar» en un módulo (la página vuelve al resumen del servidor). */
  onCancelar?: () => void;
  /** Qué hacer tras guardar un módulo con éxito. */
  onGuardado?: () => void;
}) {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const [modulos, setModulos] = useState<ModuloServidor[] | null>(null);
  const [error, setError] = useState<unknown>(false);
  const [intento, setIntento] = useState(0);
  // Qué módulo se está viendo: solo UNA tarjeta a la vez (no una lista interminable).
  const [vista, setVista] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    datos.servidores
      .modulos(servidorId, idioma)
      .then((m) => {
        if (activo) setModulos(m);
      })
      .catch((err) => {
        if (activo) setError(err);
      });
    return () => {
      activo = false;
    };
  }, [datos, servidorId, idioma, intento]);

  // Tras guardar se vuelve a pedir el módulo entero (no se confía en lo escrito: manda el servidor).
  const recargar = useCallback(() => setIntento((n) => n + 1), []);

  if (error)
    return (
      <ErrorCarga
        mensaje="modsLoadErr"
        error={error}
        onReintentar={() => {
          setError(false);
          recargar();
        }}
      />
    );
  if (modulos === null)
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );

  // El modo «un solo módulo» (llegada desde el catálogo con `?modulo=…`) dura SOLO mientras ese módulo siga sin
  // activar: es la configuración guiada. Una vez activo, la URL conserva el parámetro pero hay que ver el resto de
  // módulos (el desplegable «Activar más módulos»), con ese módulo como el seleccionado.
  const solo =
    soloModulo !== undefined && modulos.some((m) => m.id === soloModulo && !m.activado)
      ? soloModulo
      : undefined;
  const visibles = modulos.filter((m) => solo === undefined || m.id === solo);
  const activos = visibles.filter((m) => m.activado);
  const inactivos = visibles.filter((m) => !m.activado);
  // Por defecto, el primer módulo activo (o el elegido en la URL si ya está activo); si la persona eligió otro, ese.
  const mostrado =
    visibles.find((m) => m.id === vista) ??
    (solo !== undefined ? visibles[0] : activos.find((m) => m.id === soloModulo)) ??
    activos[0] ??
    null;
  const mostradoInactivo = mostrado !== null && !mostrado.activado;

  return (
    // Ancho acotado: cada función cabe en una columna legible (descripción entera, campos y botones), no a pantalla completa.
    <div style={{ maxWidth: 640 }}>
      <p className="muted">{t("modsIntro")}</p>
      {solo === undefined && activos.length > 1 && (
        <div style={{ marginBottom: 12 }}>
          <SelectorSegmentado
            etiquetaGrupo={t("modActiveList")}
            valor={mostradoInactivo ? "" : (mostrado?.id ?? "")}
            onCambio={(v) => setVista(v)}
            opciones={activos.map((m) => ({
              valor: m.id,
              contenido: m.nombre,
              etiqueta: m.nombre,
            }))}
          />
        </div>
      )}
      {solo === undefined && inactivos.length > 0 && (
        // Bien visible: botón azul que despliega la lista de módulos aún sin activar.
        <div style={{ marginBottom: 16, maxWidth: 360 }}>
          <Desplegable
            primario
            etiqueta={t("modMore")}
            valor={mostradoInactivo ? mostrado.id : ""}
            opciones={[
              { valor: "", texto: t("modMorePick") },
              ...inactivos.map((m) => ({
                valor: m.id,
                texto: `${m.nombre} · ${t("modInactive")}`,
              })),
            ]}
            onCambio={(v) => setVista(v === "" ? null : v)}
          />
        </div>
      )}
      {mostrado && (
        <TarjetaModulo
          key={`${mostrado.id}-${mostrado.activado}-${mostrado.campos.map((c) => c.guardado).join("")}`}
          servidorId={servidorId}
          modulo={mostrado}
          {...(mostradoInactivo && solo === undefined
            ? { onCancelar: () => setVista(null) }
            : onCancelar
              ? { onCancelar }
              : {})}
          {...(onGuardado ? { onGuardado } : {})}
          onCambio={(nuevo) =>
            setModulos((lista) =>
              (lista ?? []).map((x) =>
                x.id === mostrado.id
                  ? (nuevo ?? {
                      ...x,
                      activado: false,
                      campos: x.campos.map((c) => ({ ...c, guardado: false, valor: null })),
                    })
                  : x,
              ),
            )
          }
        />
      )}
      {!mostrado && visibles.length > 0 && <p className="muted">{t("modNoneActive")}</p>}
      {modulos.length === 0 && <p className="muted">{t("modsNone")}</p>}
    </div>
  );
}
