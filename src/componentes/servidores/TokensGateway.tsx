"use client";

/**
 * Tokens de gateway: la credencial que usa Claude Code para llegar a tus servidores a través del
 * panel (ADR-011: nunca es una clave de Anthropic). El valor completo se muestra UNA sola vez, al
 * crearlo; después solo se ve su nombre, alcance y último uso. Se pueden revocar y, una vez revocados, borrar de la lista.
 */
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { claveDeError } from "@/i18n/errores";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { Modal } from "@/componentes/ui/Modal";
import { ExigeDosFactores } from "@/componentes/cuenta/ExigeDosFactores";
import { useConfirmaciones } from "@/componentes/cuenta/useConfirmaciones";
import { ModalConfirmar } from "@/componentes/ui/ModalConfirmar";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import {
  type CaducidadNuevoToken,
  type ServidorMcp,
  type TokenGateway,
} from "@/datos/tipos";
import {
  AvisoAntelacion,
  diasDeVigencia,
  OPCIONES_CADUCIDAD_GATEWAY,
  SelectorVigencia,
  valorVigenciaDe,
  type ValorVigencia,
} from "./CaducidadToken";
import { useTexto } from "@/i18n/proveedor";
import { copiarAlPortapapeles } from "@/lib/copiar";
import { useHace } from "./useHace";
import { useTokensPorDefecto } from "./useTokensPorDefecto";

/** Con más tokens que estos (activos + revocados) la lista deja de crecer y se desplaza dentro de su caja. */
export const MAX_FILAS_SIN_SCROLL = 10;

/** Valor que representa «todos los servidores» en el selector de alcance. */
const TODOS = "__todos__";

const OPCIONES_CADUCIDAD = OPCIONES_CADUCIDAD_GATEWAY;

/** Formulario del token nuevo (vive dentro del Modal: al cerrarse se limpia solo). */
function FormularioToken({
  servidores,
  numero,
  onCrear,
  onCerrar,
}: {
  servidores: ServidorMcp[];
  numero: number;
  onCrear: (
    nombre: string,
    alcance: string[] | "all",
    caducidad: CaducidadNuevoToken,
  ) => Promise<void>;
  onCerrar: () => void;
}) {
  const t = useTexto();
  const [nombre, setNombre] = useState(t("tokenNameDefault", { n: numero }));
  const [alcance, setAlcance] = useState(TODOS);
  const [enviando, setEnviando] = useState(false);
  // Empieza con lo elegido en Preferencias (defecto: 3 meses y sin aviso); si la persona ya tocó algo, no se le cambia.
  const [vigencia, setVigencia] = useState<ValorVigencia>(valorVigenciaDe(90, OPCIONES_CADUCIDAD));
  const [aviso, setAviso] = useState<number | null>(null);
  const defectos = useTokensPorDefecto();
  const tocado = useRef(false);
  useEffect(() => {
    if (!defectos || tocado.current) return;
    setVigencia(valorVigenciaDe(defectos.gatewayDias, OPCIONES_CADUCIDAD));
    setAviso(defectos.gatewayDias === null ? null : defectos.gatewayAvisoDias);
  }, [defectos]);
  const dias = diasDeVigencia(vigencia);

  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    if (dias === "invalido") return;
    setEnviando(true);
    await onCrear(nombre, alcance === TODOS ? "all" : [alcance], {
      dias,
      // Avisar de algo que no caduca no tiene sentido: sin caducidad no hay aviso.
      avisoDias: dias === null ? null : aviso,
    });
    setEnviando(false);
  }

  return (
    <form onSubmit={alEnviar} noValidate>
      <div className="form">
        <Campo
          etiqueta={t("tokNameLbl")}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={80}
        />
        <div className="field">
          <label htmlFor="alcance-token">{t("colScope")}</label>
          <select id="alcance-token" value={alcance} onChange={(e) => setAlcance(e.target.value)}>
            <option value={TODOS}>{t("scopeAll")}</option>
            {servidores.map((s) => (
              <option key={s.id} value={s.nombre}>
                {s.nombre}
              </option>
            ))}
          </select>
        </div>
        <SelectorVigencia
          id="caducidad-token"
          etiqueta={t("expExpiresIn")}
          opciones={OPCIONES_CADUCIDAD}
          permitirNunca
          valor={vigencia}
          onChange={(v) => {
            tocado.current = true;
            setVigencia(v);
          }}
        />
        {dias !== null && (
          <AvisoAntelacion
            id="aviso-token"
            dias={aviso}
            onChange={(a) => {
              tocado.current = true;
              setAviso(a);
            }}
          />
        )}
      </div>
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton onClick={onCerrar}>{t("cancel")}</Boton>
        <Boton
          variante="primary"
          type="submit"
          alFinal
          disabled={enviando || nombre.trim() === "" || dias === "invalido"}
        >
          {t("tokCreate")}
        </Boton>
      </div>
    </form>
  );
}

export function TokensGateway() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const { hace, refrescar } = useHace();
  const [tokens, setTokens] = useState<TokenGateway[] | null>(null);
  const [servidores, setServidores] = useState<ServidorMcp[]>([]);
  const [error, setError] = useState<unknown>(false);
  const [intento, setIntento] = useState(0);
  const [modalAbierto, setModalAbierto] = useState(false);
  // El valor completo del último token creado: se muestra una sola vez.
  const [recienCreado, setRecienCreado] = useState<string | null>(null);
  // Token que se va a revocar (a la espera de la segunda confirmación).
  const [aRevocar, setARevocar] = useState<TokenGateway | null>(null);
  const { pedir, noVolverAPreguntar } = useConfirmaciones();

  // Mientras el valor del token está a la vista, recargar o cerrar la pestaña pide confirmación: se perdería.
  useEffect(() => {
    if (recienCreado === null) return;
    const avisarSalida = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", avisarSalida);
    return () => window.removeEventListener("beforeunload", avisarSalida);
  }, [recienCreado]);

  useEffect(() => {
    let activo = true;
    Promise.all([datos.tokens.listar(), datos.servidores.listar()])
      .then(([tk, sv]) => {
        if (!activo) return;
        setTokens(tk);
        setServidores(sv);
        refrescar();
      })
      .catch((err) => {
        if (activo) setError(err);
      });
    return () => {
      activo = false;
    };
  }, [datos, refrescar, intento]);

  async function crear(nombre: string, alcance: string[] | "all", caducidad: CaducidadNuevoToken) {
    try {
      const creado = await datos.tokens.crear(nombre, alcance, caducidad);
      setTokens((lista) => [creado.registro, ...(lista ?? [])]);
      setRecienCreado(creado.token);
      setModalAbierto(false);
    } catch (err) {
      // El servidor repite la exigencia del 2FA aunque la interfaz ya la haya comprobado.
      if (err instanceof ErrorFuente && err.codigo === "sin_2fa") avisar(t("need2faToken"));
      else avisar(t(claveDeError(err)));
    }
  }

  async function revocar(id: string) {
    try {
      const actualizado = await datos.tokens.revocar(id);
      setTokens((lista) => (lista ?? []).map((x) => (x.id === id ? actualizado : x)));
      avisar(t("tokenRevoked"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    }
  }

  async function borrar(id: string) {
    try {
      await datos.tokens.borrar(id);
      setTokens((lista) => (lista ?? []).filter((x) => x.id !== id));
      avisar(t("tokenDeleted"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    }
  }

  async function copiar(valor: string) {
    avisar(t((await copiarAlPortapapeles(valor)) ? "ccCopied" : "errGeneric"));
  }

  if (error)
    return (
      <ErrorCarga
        mensaje="tokLoadErr"
        error={error}
        onReintentar={() => {
          setError(false);
          setIntento((n) => n + 1);
        }}
      />
    );
  // Dirección del gateway del primer servidor de la plataforma (o del primero que haya).

  return (
    <Tarjeta relleno style={{ marginBottom: 16 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 8,
        }}
      >
        <div>
          <h2 style={{ margin: 0 }}>{t("gwTitle")}</h2>
          <p className="muted small" style={{ margin: "2px 0 0" }}>
            {t("gwDesc")}
          </p>
        </div>
        <Boton variante="primary" onClick={() => setModalAbierto(true)}>
          {t("newToken")}
        </Boton>
      </div>

      {tokens === null ? (
        <p className="muted" role="status">
          {t("cargando")}
        </p>
      ) : (
        <div
          className={`table-wrap${tokens.length > MAX_FILAS_SIN_SCROLL ? " table-wrap-scroll" : ""}`}
          tabIndex={0}
          role="region"
          aria-label={t("gwTitle")}
        >
          <table>
            <thead>
              <tr>
                <th>{t("colName")}</th>
                <th>{t("colScope")}</th>
                <th>{t("colLastUse")}</th>
                <th>{t("tokColExpires")}</th>
                <th>{t("colStatus")}</th>
                <th>
                  <span className="sin-ver">{t("colActions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {tokens.map((tk) => (
                <tr key={tk.id}>
                  <td>
                    <b>{tk.nombre}</b>
                  </td>
                  <td>{tk.alcance === "all" ? t("scopeAll") : tk.alcance.join(", ")}</td>
                  <td className="muted">{tk.ultimoUso ? hace(tk.ultimoUso) : t("never")}</td>
                  <td className="muted">
                    {tk.caducaEn ? (
                      <>
                        {new Date(tk.caducaEn).toLocaleDateString()}
                        {tk.avisoDias !== null && (
                          <span className="small" style={{ display: "block" }}>
                            {t("tokExpiresWarn", { n: tk.avisoDias })}
                          </span>
                        )}
                      </>
                    ) : (
                      t("tokExpiresNever")
                    )}
                  </td>
                  <td>
                    <Etiqueta estado={tk.estado === "active" ? "online" : "rejected"}>
                      {t(
                        tk.estado === "active"
                          ? "active"
                          : tk.estado === "expired"
                            ? "expired"
                            : "revoked",
                      )}
                    </Etiqueta>
                  </td>
                  <td>
                    {(tk.estado === "active" || tk.estado === "expired") && (
                      <Boton
                        pequeno
                        variante="danger"
                        onClick={() => (pedir("revocarToken") ? setARevocar(tk) : revocar(tk.id))}
                        aria-label={`${t("revoke")}: ${tk.nombre}`}
                      >
                        {t("revoke")}
                      </Boton>
                    )}
                    {tk.estado === "revoked" && (
                      <Boton
                        pequeno
                        variante="danger"
                        onClick={() => void borrar(tk.id)}
                        aria-label={`${t("tokenDelete")}: ${tk.nombre}`}
                      >
                        {t("tokenDelete")}
                      </Boton>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Segunda confirmación al revocar; la casilla la desactiva (se recuerda en los ajustes). */}
      <ModalConfirmar
        abierto={aRevocar !== null}
        titulo={t("confRevokeTokenTitle")}
        textoAccion={t("revoke")}
        onCerrar={() => setARevocar(null)}
        onConfirmar={(noVolver) => {
          const tk = aRevocar;
          setARevocar(null);
          if (noVolver) void noVolverAPreguntar("revocarToken");
          if (tk) void revocar(tk.id);
        }}
      >
        <p className="small">{t("confRevokeTokenText", { nombre: aRevocar?.nombre ?? "" })}</p>
      </ModalConfirmar>

      {/*
        El valor del token nuevo se enseña SOLO en esta ventana (decisión del titular, 2026-11-30): al cerrarla
        se borra de la memoria de la página y no hay forma de volver a verlo. Así no se queda a la vista mientras
        se navega ni se muestra a quien mire la pantalla después.
      */}
      <Modal
        abierto={recienCreado !== null}
        titulo={t("tokenDoneTitle")}
        onCerrar={() => setRecienCreado(null)}
        soloConBoton
        etiquetaCerrar={t("close")}
      >
        <Alerta tipo="ok">{t("tokenCreated")}</Alerta>
        <pre
          className="code"
          data-testid="token-nuevo"
          style={{ margin: "12px 0", userSelect: "all" }}
        >
          {recienCreado}
        </pre>
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          {/* Lo importante es copiarlo: ese botón destaca; «Ya lo he copiado» es el cierre, sin protagonismo. */}
          <Boton variante="primary" onClick={() => recienCreado && void copiar(recienCreado)}>
            {t("copyToken")}
          </Boton>
          <Boton onClick={() => setRecienCreado(null)}>{t("tokenDoneClose")}</Boton>
        </div>
      </Modal>

      <Modal
        abierto={modalAbierto}
        titulo={t("tokNewTitle")}
        onCerrar={() => setModalAbierto(false)}
      >
        {/* Un token de gateway da acceso a tus servidores desde herramientas de terceros (Claude Code): exige 2FA (doc 20 §3.5). */}
        <ExigeDosFactores motivo="need2faToken" onCerrar={() => setModalAbierto(false)}>
          <FormularioToken
            servidores={servidores}
            numero={(tokens?.length ?? 0) + 1}
            onCrear={crear}
            onCerrar={() => setModalAbierto(false)}
          />
        </ExigeDosFactores>
      </Modal>
    </Tarjeta>
  );
}
