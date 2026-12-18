"use client";

/**
 * "Modules" tab of a MULTIPURPOSE server: the person enables the modules they need and fills in their data.
 * Each module's form IS GENERATED from the schema the MCP sends (`GET /servers/:id/modules`): neither the panel nor
 * the browser knows the fields beforehand, so a new MCP module appears here without touching the panel.
 *
 * SECRETS: a secret field never carries a value. "Stored" is shown and the field stays empty; if left empty the existing
 * one is KEPT, and if something is typed it REPLACES the previous one. Only what the person touched is sent.
 * An already enabled module cannot be half "emptied": it is either saved with its data or disabled (deleting credentials).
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

/** Text of an MCP validation error: it says WHICH field and, if known, WHY (never the value typed). */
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

/** A module: its card and its form. It lives with its own state (what is typed is discarded on reload). */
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
  /** Called after saving successfully (the page takes the person to see the already active tools). */
  onGuardado?: () => void;
  /** "Cancel": discards what is typed and leaves this configuration (the page returns to the server summary). */
  onCancelar?: () => void;
}) {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  // Only what the person touches: so an untouched secret is neither resent nor lost.
  const [tocados, setTocados] = useState<Record<string, Texto>>({});
  const [error, setError] = useState<{ texto: string; campo?: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [quitando, setQuitando] = useState(false);
  // Instagram module only: its token's expiry (loaded with the server's data).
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
  // Field whose help ("Detect my chat") is running.
  const [accionando, setAccionando] = useState<string | null>(null);

  // Alternative channels (e.g. Telegram / ntfy): if the module has fields with a group, ONE is chosen and only
  // its fields are shown, so it does not look like all must be filled in. It starts with the one that already has stored data.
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
  // Fields seen now: those without a group (always) and those of the chosen group.
  const visibles = modulo.campos.filter((c) => !c.grupo || c.grupo.id === grupoElegido);

  const valorDe = (nombre: string, inicial: string | number | boolean | null): Texto =>
    nombre in tocados
      ? tocados[nombre]!
      : typeof inicial === "number"
        ? String(inicial)
        : (inicial ?? "");

  /** Turns a server failure into the message shown, pointing out the field and the reason. */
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

  /** Help next to a field (e.g. "Detect my chat"): it uses what is typed, fills in the field and stores nothing. */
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

  /** Module button (e.g. "Send test notice"): it uses what is ALREADY stored, not what is typed in the form. */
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
    // Only touched fields are sent (and, in a new module, those with a value).
    const valores: ValoresModulo = {};
    // Only the channel being viewed is sent: what was typed in another, abandoned channel is not stored.
    for (const c of visibles) {
      if (!(c.nombre in tocados)) continue;
      const v = tocados[c.nombre]!;
      if (c.secreto && v === "") continue; // empty = keep what is stored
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
              // Nothing typed is stored: the form is emptied and left.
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
  /** If given, only the function chosen on creating the server is shown (one server = one function). */
  soloModulo?: string;
  /** What to do on pressing "Cancel" in a module (the page returns to the server summary). */
  onCancelar?: () => void;
  /** What to do after saving a module successfully. */
  onGuardado?: () => void;
}) {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const [modulos, setModulos] = useState<ModuloServidor[] | null>(null);
  const [error, setError] = useState<unknown>(false);
  const [intento, setIntento] = useState(0);
  // Which module is being viewed: only ONE card at a time (not an endless list).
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

  // After saving the whole module is requested again (what was typed is not trusted: the server rules).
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

  // "Single module" mode (arriving from the catalogue with `?modulo=…`) lasts ONLY while that module is not yet
  // active: it is the guided configuration. Once active, the URL keeps the parameter but the rest of the
  // modules must be seen (the "Enable more modules" dropdown), with that module as the selected one.
  const solo =
    soloModulo !== undefined && modulos.some((m) => m.id === soloModulo && !m.activado)
      ? soloModulo
      : undefined;
  const visibles = modulos.filter((m) => solo === undefined || m.id === solo);
  const activos = visibles.filter((m) => m.activado);
  const inactivos = visibles.filter((m) => !m.activado);
  // By default, the first active module (or the one chosen in the URL if already active); if the person chose another, that one.
  const mostrado =
    visibles.find((m) => m.id === vista) ??
    (solo !== undefined ? visibles[0] : activos.find((m) => m.id === soloModulo)) ??
    activos[0] ??
    null;
  const mostradoInactivo = mostrado !== null && !mostrado.activado;

  return (
    // Bounded width: each function fits in a readable column (whole description, fields and buttons), not full screen.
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
        // Clearly visible: a blue button that unfolds the list of modules not yet enabled.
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
