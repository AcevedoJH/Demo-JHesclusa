"use client";

/**
 * Window for ONE measure on an account (suspend, reactivate, block or delete).
 * Only the owner opens it, from the person's profile. As in the mockup:
 *  - the category is mandatory (except on reactivating) and recommends a severity;
 *  - the text for the person is filled in ONLY with a polite template; if the owner edits it it is no longer overwritten
 *    and the template can be "restored";
 *  - blocking and deleting ask to type the exact email; deleting, in addition, two checkboxes;
 *  - EVERY measure re-confirms the password (not the 2FA code: the owner's account already requires it to sign in);
 *  - "what the person will see" is shown before applying.
 * The server repeats ALL these checks: here the owner is only spared a trip with an obvious error.
 */
import { useId, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import { Modal } from "@/componentes/ui/Modal";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { ResultadoMedida, SolicitudMedida, TipoMedida, UsuarioListado } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { CATEGORIAS_MODERACION, claveDeCategoria } from "@/lib/categoriasModeracion";
import { plantillaMedida } from "@/lib/plantillasMedida";

/** Minimum characters of the explanation (the same the server requires). */
const EXPLICACION_MIN = 20;

const TITULO: Record<TipoMedida, ClaveTexto> = {
  suspend: "msTSuspend",
  reactivate: "msTReactivate",
  block: "msTBlock",
  delete: "msTDelete",
};
const INFO: Record<TipoMedida, ClaveTexto> = {
  suspend: "msInfoSuspend",
  reactivate: "msInfoReactivate",
  block: "msInfoBlock",
  delete: "msInfoDelete",
};
const HECHO: Record<TipoMedida, ClaveTexto> = {
  suspend: "msDoneSuspend",
  reactivate: "msDoneReactivate",
  block: "msDoneBlock",
  delete: "msDoneDelete",
};

interface Props {
  usuario: UsuarioListado;
  tipo: TipoMedida;
  onCerrar: () => void;
  /** The server already applied the measure. */
  onAplicada: (resultado: ResultadoMedida) => void;
}

function Formulario({ usuario, tipo, onCerrar, onAplicada }: Props) {
  const { t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const idResultado = useId();

  const [categoria, setCategoria] = useState("");
  const [resultado, setResultado] = useState<"clear" | "warn">("clear");
  // null = the text is the template (recomputed by itself); a text = the owner edited it and it is no longer overwritten.
  const [editado, setEditado] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  const [correo, setCorreo] = useState("");
  const [evidencia, setEvidencia] = useState(false);
  const [irreversible, setIrreversible] = useState(false);
  const [clave, setClave] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);

  // With 2 warnings the next would be the third: it must be a block, not a reactivation with a warning.
  const terceroAviso = usuario.avisos >= 2;
  const avisoNuevo = tipo === "reactivate" && resultado === "warn" ? usuario.avisos + 1 : 0;
  const plantilla = plantillaMedida(t, tipo === "delete" ? "block" : tipo, categoria, avisoNuevo);
  const explicacion = editado ?? plantilla;
  const cat = CATEGORIAS_MODERACION.find((c) => c.id === categoria);
  const pideCategoria = tipo !== "reactivate";
  const pideExplicacion = tipo !== "delete";
  const pideCorreo = tipo === "block" || tipo === "delete";

  async function aplicar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    // Obvious checks (the server repeats them all).
    let fallo: ClaveTexto | null = null;
    if (pideCategoria && !cat) fallo = "msErrCat";
    else if (tipo === "block" && usuario.estado === "active" && cat?.gravedad !== "critical")
      fallo = "msErrNeedSusp";
    else if (pideExplicacion && explicacion.trim().length < EXPLICACION_MIN) fallo = "msErrReason";
    else if (pideCorreo && correo.trim().toLowerCase() !== usuario.correo.toLowerCase())
      fallo = "msErrEmail";
    else if (tipo === "delete" && !(evidencia && irreversible)) fallo = "msErrChecks";
    else if (clave === "") fallo = "msErrAuth";
    setError(fallo);
    if (fallo) return;

    const comun = { clave, ...(nota.trim() ? { nota: nota.trim() } : {}) };
    const texto = explicacion.trim();
    let solicitud: SolicitudMedida;
    if (tipo === "suspend") solicitud = { tipo, categoria, explicacion: texto, ...comun };
    else if (tipo === "block")
      solicitud = { tipo, categoria, explicacion: texto, confirmarCorreo: correo.trim(), ...comun };
    else if (tipo === "reactivate") solicitud = { tipo, resultado, explicacion: texto, ...comun };
    else solicitud = { tipo, categoria, confirmarCorreo: correo.trim(), ...comun };

    setEnviando(true);
    try {
      const res = await datos.usuarios.aplicarMedida(usuario.id, solicitud);
      avisar(t(HECHO[tipo]));
      if (res.servidoresPendientes > 0) avisar(t("msPending", { n: res.servidoresPendientes }));
      if (!res.personaAvisada) avisar(t("msNotNotified"));
      onAplicada(res);
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "clave") setError("msErrAuth");
      else if (err instanceof ErrorFuente && err.codigo === "validacion") setError("msErrReason");
      else setError(claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  const rec = cat
    ? t("msRec", {
        s: t(
          cat.gravedad === "critical"
            ? "sevCritical"
            : cat.gravedad === "grave"
              ? "sevGrave"
              : "sevLight",
        ),
        r: t(
          cat.gravedad === "critical"
            ? "msRecCritical"
            : cat.gravedad === "grave"
              ? "msRecGrave"
              : "msRecLight",
        ),
      })
    : null;

  return (
    <form onSubmit={aplicar} noValidate>
      <Alerta tipo={tipo === "delete" || tipo === "block" ? "warn" : "info"}>
        {t(INFO[tipo])}
      </Alerta>

      <div className="form" style={{ marginTop: 12 }}>
        {pideCategoria && (
          <div className="field">
            <label htmlFor={`${idResultado}-cat`}>{t("msCategory")}</label>
            <select
              id={`${idResultado}-cat`}
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
            >
              <option value="">{t("msCatPick")}</option>
              {CATEGORIAS_MODERACION.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.clave)}
                </option>
              ))}
            </select>
            {rec && <div className="hint">{rec}</div>}
          </div>
        )}

        {tipo === "reactivate" && (
          <div role="radiogroup" aria-labelledby={`${idResultado}-r`}>
            <div id={`${idResultado}-r`} style={{ fontWeight: 600, marginBottom: 4 }}>
              {t("msOutcome")}
            </div>
            <div className="check">
              <input
                id={`${idResultado}-clear`}
                type="radio"
                name={`${idResultado}-res`}
                checked={resultado === "clear"}
                onChange={() => setResultado("clear")}
              />
              <label htmlFor={`${idResultado}-clear`}>{t("msOutClear")}</label>
            </div>
            <div className="check">
              <input
                id={`${idResultado}-warn`}
                type="radio"
                name={`${idResultado}-res`}
                checked={resultado === "warn"}
                disabled={terceroAviso}
                onChange={() => setResultado("warn")}
              />
              <label htmlFor={`${idResultado}-warn`}>
                {t("msOutWarn", { n: usuario.avisos + 1 })}
              </label>
            </div>
            {terceroAviso && (
              <Alerta tipo="warn" style={{ margin: "8px 0 0" }}>
                {t("msOutThird")}
              </Alerta>
            )}
          </div>
        )}

        {pideExplicacion && (
          <>
            <AreaTexto
              etiqueta={t("msReason")}
              ayuda={`${t("msReasonHint")} ${t("msReasonHint2")}`}
              rows={7}
              value={explicacion}
              onChange={(e) => setEditado(e.target.value)}
              maxLength={2000}
              editable
            />
            {editado !== null && (
              <div>
                <p className="small muted" style={{ margin: "0 0 6px" }}>
                  {t("msEdited")}
                </p>
                <Boton type="button" pequeno onClick={() => setEditado(null)}>
                  {t("msRestore")}
                </Boton>
              </div>
            )}
          </>
        )}

        <AreaTexto
          etiqueta={t("msNote")}
          rows={2}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          maxLength={2000}
        />

        {pideCorreo && (
          <Campo
            etiqueta={t("msTypeEmail", { e: usuario.correo })}
            type="text"
            autoComplete="off"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
          />
        )}

        {tipo === "delete" && (
          <>
            <Casilla checked={evidencia} onChange={(e) => setEvidencia(e.target.checked)}>
              {t("msEvid")}
            </Casilla>
            <Casilla checked={irreversible} onChange={(e) => setIrreversible(e.target.checked)}>
              {t("msIrrev")}
            </Casilla>
          </>
        )}

        {pideExplicacion && explicacion.trim() !== "" && (
          <Alerta tipo="info" aria-label={t("msPreview")}>
            <b>{t("msPreview")}</b>
            {cat && (
              <p className="small" style={{ margin: "6px 0 0" }}>
                <b>{t("msPrevCat")}:</b> {t(claveDeCategoria(cat.id))}
              </p>
            )}
            <p style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{explicacion}</p>
            <p className="small" style={{ margin: "6px 0 0" }}>
              {t("msPrevBy")} {t("msPrevClaim")}
            </p>
          </Alerta>
        )}

        <Campo
          etiqueta={t("msPw")}
          type="password"
          autoComplete="current-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />

        {error && <Alerta tipo="err">{t(error)}</Alerta>}
      </div>

      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton type="button" onClick={onCerrar}>
          {t("cancel")}
        </Boton>
        <Boton
          variante={tipo === "block" || tipo === "delete" ? "danger" : "primary"}
          type="submit"
          alFinal
          disabled={enviando}
        >
          {t(
            tipo === "suspend"
              ? "msSuspend"
              : tipo === "reactivate"
                ? "msReactivate"
                : tipo === "block"
                  ? "msBlock"
                  : "msDelete",
          )}
        </Boton>
      </div>
    </form>
  );
}

export function ModalMedida({
  usuario,
  tipo,
  ...resto
}: Omit<Props, "usuario" | "tipo"> & { usuario: UsuarioListado | null; tipo: TipoMedida | null }) {
  const { t } = usePreferencias();
  return (
    <Modal
      abierto={usuario !== null && tipo !== null}
      titulo={usuario && tipo ? t(TITULO[tipo], { u: usuario.nombre }) : ""}
      onCerrar={resto.onCerrar}
      soloConBoton
    >
      {usuario && tipo && (
        <Formulario key={`${usuario.id}-${tipo}`} usuario={usuario} tipo={tipo} {...resto} />
      )}
    </Modal>
  );
}
