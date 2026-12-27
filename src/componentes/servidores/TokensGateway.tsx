"use client";

/**
 * Gateway tokens: the credential Claude Code uses to reach your servers through the
 * panel (never an Anthropic key). The full value is shown ONLY once, on
 * creating it; afterwards only its name, scope and last use are seen. They can be revoked and, once revoked, deleted from the list.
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
import { type CaducidadNuevoToken, type ServidorMcp, type TokenGateway } from "@/datos/tipos";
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

/** With more tokens than this (active + revoked) the list stops growing and scrolls inside its box. */
export const MAX_FILAS_SIN_SCROLL = 10;

/** Value representing "all servers" in the scope selector. */
const TODOS = "__todos__";

const OPCIONES_CADUCIDAD = OPCIONES_CADUCIDAD_GATEWAY;

/** Notice (window event) that a token was created outside this list. */
export const EVENTO_TOKENS = "jah-tokens-cambiaron";

/** New token form (it lives inside the Modal: on closing it clears itself). */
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
  // It starts with what was chosen in Preferences (default: 3 months and no warning); if the person already touched something, it is not changed.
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
      // Warning about something that does not expire makes no sense: without an expiry there is no warning.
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
  // The full value of the last token created: it is shown only once.
  const [recienCreado, setRecienCreado] = useState<string | null>(null);
  // Token about to be revoked (awaiting the second confirmation).
  const [aRevocar, setARevocar] = useState<TokenGateway | null>(null);
  const { pedir, noVolverAPreguntar } = useConfirmaciones();

  // While the token's value is in view, reloading or closing the tab asks for confirmation: it would be lost.
  useEffect(() => {
    if (recienCreado === null) return;
    const avisarSalida = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", avisarSalida);
    return () => window.removeEventListener("beforeunload", avisarSalida);
  }, [recienCreado]);

  // The "Connect your agent" assistant creates tokens on its own: it notifies so this list refreshes.
  useEffect(() => {
    const recargar = () => setIntento((n) => n + 1);
    window.addEventListener(EVENTO_TOKENS, recargar);
    return () => window.removeEventListener(EVENTO_TOKENS, recargar);
  }, []);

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
      // The server repeats the 2FA requirement even though the interface already checked it.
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
  // Gateway address of the platform's first server (or the first there is).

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

      {/* Second confirmation on revoking; the checkbox disables it (remembered in the settings). */}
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
       *         The new token's value is shown ONLY in this window: on closing it
       *         it is erased from the page's memory and there is no way to see it again. This way it does not stay in view while
       *         navigating nor is it shown to whoever looks at the screen afterwards.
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
          {/* What matters is copying it: that button stands out; "I have copied it" is the close, without prominence. */}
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
        {/* A gateway token gives access to your servers from third-party tools (Claude Code): it requires 2FA. */}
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
