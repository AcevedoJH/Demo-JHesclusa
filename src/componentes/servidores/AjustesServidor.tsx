"use client";

/**
 * Pestaña «Ajustes» de un servidor (BE-5, paso 5.8): nombre y categoría, fecha de emisión del token de Instagram
 * (sin terminal) y cambio de las credenciales cifradas (solo la persona titular, con su contraseña de nuevo).
 */
import { useRecargarSecciones } from "@/componentes/panel/ProveedorSecciones";
import { useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { CampoSecreto } from "@/componentes/ui/CampoSecreto";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import { useSesion } from "@/datos/sesion";
import type { ServidorMcp } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import {
  aCambiosIg,
  BloqueCaducidadIg,
  caducidadIgValida,
  caducidadIgIgual,
  estadoInicialIg,
  type EstadoCaducidadIg,
} from "./CaducidadToken";
import { CATEGORIAS_SERVIDOR, type CategoriaServidor } from "@/lib/categoriasServidor";

interface Props {
  servidor: ServidorMcp;
  /** Se llama con el servidor ya actualizado (trae la versión nueva). */
  onCambio: (servidor: ServidorMcp) => void;
  /** Solo servidores multiuso: lleva a la pestaña «Módulos», donde se cambian los tokens de cada función. */
  onIrAModulos?: () => void;
}

type Fallo = { clave: ClaveTexto; campo?: string } | null;
const mostrar = (f: Fallo, t: ReturnType<typeof useTexto>) =>
  f && <Alerta tipo="err">{t(f.clave, f.campo ? { campo: f.campo } : undefined)}</Alerta>;

export function AjustesServidor({ servidor, onCambio, onIrAModulos }: Props) {
  const t = useTexto();
  const datos = useDatos();
  const recargarSecciones = useRecargarSecciones();
  const avisar = useAviso();
  const { sesion } = useSesion();
  const esTitular = sesion.estado === "autenticado" && sesion.usuario.rol === "owner";
  const conCola = servidor.tipo === "approval-queue";
  // Con cola o multiuso: tienen fecha de emisión, «válido por» y aviso del token de Instagram (el multiuso solo
  // tiene el token de Instagram si el módulo está en uso; el servidor decide con `tokenEmitidoEn`).
  const conTokenIg = conCola || servidor.tipo === "multipurpose";

  // — Datos generales
  const [nombre, setNombre] = useState(servidor.nombre);
  const [categoria, setCategoria] = useState<CategoriaServidor>(servidor.categoria);
  const [falloGeneral, setFalloGeneral] = useState<Fallo>(null);
  const [guardando, setGuardando] = useState(false);

  // — Fecha del token
  const [cad, setCad] = useState<EstadoCaducidadIg>(estadoInicialIg(servidor));
  const [falloFecha, setFalloFecha] = useState<Fallo>(null);
  // «Guardar» se apaga mientras lo escrito sea lo que ya tiene el servidor (también justo tras guardar).
  const sinCambiosIg = caducidadIgIgual(cad, estadoInicialIg(servidor));

  // Servidor multiuso: solo tiene token de Instagram si ese módulo está activado.
  const [igActivo, setIgActivo] = useState(false);
  useEffect(() => {
    if (servidor.tipo !== "multipurpose" || !servidor.conectado) return;
    let activo = true;
    datos.servidores
      .modulos(servidor.id, "es")
      .then((l) => activo && setIgActivo(l.some((m) => m.id === "instagram" && m.activado)))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos, servidor.id, servidor.tipo, servidor.conectado]);

  // — Credenciales
  const [tokenAdmin, setTokenAdmin] = useState("");
  const [tokenMcp, setTokenMcp] = useState("");
  const [clave, setClave] = useState("");
  const [falloCred, setFalloCred] = useState<Fallo>(null);
  const [rotando, setRotando] = useState(false);

  async function guardar(
    cambios: Parameters<typeof datos.servidores.editar>[2],
    fallo: (f: Fallo) => void,
    aviso: ClaveTexto,
    alTerminar?: () => void,
  ) {
    fallo(null);
    setGuardando(true);
    try {
      const nuevo = await datos.servidores.editar(servidor.id, servidor.version, cambios);
      // Cambiar la categoría mueve el servidor de sección: el menú debe enterarse.
      recargarSecciones();
      onCambio(nuevo);
      avisar(t(aviso));
      alTerminar?.();
    } catch (err) {
      fallo({
        clave:
          err instanceof ErrorFuente && err.codigo === "validacion"
            ? cambios.tokenEmitidoEn !== undefined ||
              cambios.tokenValidoDias !== undefined ||
              cambios.tokenAvisoDias !== undefined
              ? "setTokenBad"
              : "errMineFields"
            : claveDeError(err),
      });
    } finally {
      setGuardando(false);
    }
  }

  function alGuardarGeneral(e: FormEvent) {
    e.preventDefault();
    const cambios = {
      ...(nombre.trim() !== servidor.nombre ? { nombre } : {}),
      ...(categoria !== servidor.categoria ? { categoria } : {}),
    };
    if (Object.keys(cambios).length === 0) return;
    void guardar(cambios, setFalloGeneral, "setSaved");
  }

  async function alRotar(e: FormEvent) {
    e.preventDefault();
    setFalloCred(null);
    if (tokenAdmin === "" && tokenMcp === "") return setFalloCred({ clave: "setCredNeedOne" });
    setRotando(true);
    try {
      const nuevo = await datos.servidores.rotarCredenciales(servidor.id, {
        ...(tokenAdmin !== "" ? { tokenAdmin } : {}),
        ...(tokenMcp !== "" ? { tokenMcp } : {}),
        clave,
      });
      onCambio(nuevo);
      avisar(t("setCredOk"));
      setTokenAdmin("");
      setTokenMcp("");
      setClave("");
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "servidor_no_valido")
        setFalloCred({ clave: "errSetCredField", campo: err.detalle?.campo ?? "—" });
      else if (err instanceof ErrorFuente && err.codigo === "validacion")
        setFalloCred({ clave: "errSetCredFields" });
      else setFalloCred({ clave: claveDeError(err) });
    } finally {
      setRotando(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Tarjeta relleno>
        <h3 style={{ marginTop: 0 }}>{t("setGeneralTitle")}</h3>
        {servidor.tipo === "multipurpose" && onIrAModulos && (
          <p className="muted small" style={{ marginTop: 0 }}>
            {t("setMultiTokensNote")}{" "}
            <Boton type="button" pequeno onClick={onIrAModulos}>
              {t("srvConfigure")}
            </Boton>
          </p>
        )}
        <form onSubmit={alGuardarGeneral} noValidate>
          {mostrar(falloGeneral, t)}
          <div className="form">
            <Campo
              etiqueta={t("colName")}
              value={nombre}
              maxLength={60}
              onChange={(e) => setNombre(e.target.value)}
            />
            <div className="field">
              <label htmlFor="set-cat">{t("srvCategory")}</label>
              <select
                id="set-cat"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as CategoriaServidor)}
              >
                {CATEGORIAS_SERVIDOR.map((c) => (
                  <option key={c} value={c}>
                    {t(`cat_${c}` as const)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="actions" style={{ border: 0, marginTop: 12 }}>
            <Boton
              variante="primary"
              type="submit"
              disabled={
                guardando ||
                nombre.trim() === "" ||
                (nombre.trim() === servidor.nombre && categoria === servidor.categoria)
              }
            >
              {t("setSave")}
            </Boton>
          </div>
        </form>
      </Tarjeta>

      {conTokenIg && (conCola || igActivo) && (
        <Tarjeta relleno>
          <h3 style={{ marginTop: 0 }}>{t("setTokenTitle")}</h3>
          <p className="muted">{t("setTokenHelp")}</p>
          <p role="status">
            {servidor.tokenDiasRestantes === null || servidor.tokenDiasRestantes === undefined
              ? t("setTokenUnknown")
              : t("setTokenDays", { n: servidor.tokenDiasRestantes })}
          </p>
          {mostrar(falloFecha, t)}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!caducidadIgValida(cad)) return;
              void guardar(
                {
                  tokenEmitidoEn: cad.emitido === "" ? null : cad.emitido,
                  ...(aCambiosIg(cad).validoDias !== undefined
                    ? { tokenValidoDias: aCambiosIg(cad).validoDias }
                    : {}),
                  tokenAvisoDias: aCambiosIg(cad).avisoDias ?? null,
                },
                setFalloFecha,
                "setSaved",
              );
            }}
            noValidate
          >
            <BloqueCaducidadIg
              id="set-cad"
              valor={cad}
              onChange={setCad}
              deshabilitado={guardando}
            />
            <div className="actions" style={{ border: 0, marginTop: 12, flexWrap: "wrap" }}>
              <Boton
                variante="primary"
                type="submit"
                disabled={guardando || !caducidadIgValida(cad) || sinCambiosIg}
              >
                {t("setSave")}
              </Boton>
              {servidor.tokenEmitidoEn && (
                <Boton
                  disabled={guardando}
                  onClick={() =>
                    void guardar(
                      { tokenEmitidoEn: null, tokenAvisoDias: null },
                      setFalloFecha,
                      "setSaved",
                      () => setCad((c) => ({ ...c, emitido: "", aviso: null })),
                    )
                  }
                >
                  {t("setTokenClear")}
                </Boton>
              )}
            </div>
          </form>
        </Tarjeta>
      )}

      {servidor.origen === "platform" && conCola && (
        <Tarjeta relleno>
          <h3 style={{ marginTop: 0 }}>{t("setCredTitle")}</h3>
          {!esTitular ? (
            <p className="muted">{t("setCredOwnerOnly")}</p>
          ) : !servidor.conectado ? (
            <p className="muted">{t("srvDisconnectedNote")}</p>
          ) : (
            <form onSubmit={alRotar} noValidate>
              <p className="muted" style={{ marginTop: 0 }}>
                {t("setCredHelp")}
              </p>
              {mostrar(falloCred, t)}
              <div className="form">
                <CampoSecreto
                  etiqueta={t("setCredAdmin")}
                  value={tokenAdmin}
                  autoComplete="off"
                  onChange={(e) => setTokenAdmin(e.target.value)}
                />
                <CampoSecreto
                  etiqueta={t("setCredMcp")}
                  value={tokenMcp}
                  autoComplete="off"
                  onChange={(e) => setTokenMcp(e.target.value)}
                />
                <Campo
                  etiqueta={t("trustPw")}
                  type="password"
                  autoComplete="current-password"
                  value={clave}
                  onChange={(e) => setClave(e.target.value)}
                />
              </div>
              <div className="actions" style={{ border: 0, marginTop: 12 }}>
                <Boton
                  variante="primary"
                  type="submit"
                  disabled={rotando || clave === "" || (tokenAdmin === "" && tokenMcp === "")}
                >
                  {t("setCredSave")}
                </Boton>
              </div>
            </form>
          )}
        </Tarjeta>
      )}
    </div>
  );
}
