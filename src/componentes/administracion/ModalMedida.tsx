"use client";

/**
 * Ventana de UNA medida sobre una cuenta (suspender, reactivar, bloquear o borrar; doc 11 §12).
 * Solo la abre el titular desde la ficha de la persona. Igual que la maqueta:
 *  - la categoría es obligatoria (menos al reactivar) y recomienda una gravedad;
 *  - el texto para la persona se rellena SOLO con una plantilla educada; si el titular lo edita ya no se pisa
 *    y puede «restaurar la plantilla»;
 *  - bloquear y borrar piden escribir el correo exacto; borrar, además, dos casillas;
 *  - TODA medida reconfirma la contraseña (no el código 2FA: la cuenta del titular ya lo exige para entrar);
 *  - se enseña «lo que verá la persona» antes de aplicar.
 * El servidor repite TODAS estas comprobaciones: aquí solo se ahorra al titular un viaje con un error evidente.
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

/** Mínimo de caracteres de la explicación (lo mismo que exige el servidor). */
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
  /** El servidor ya aplicó la medida. */
  onAplicada: (resultado: ResultadoMedida) => void;
}

function Formulario({ usuario, tipo, onCerrar, onAplicada }: Props) {
  const { t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const idResultado = useId();

  const [categoria, setCategoria] = useState("");
  const [resultado, setResultado] = useState<"clear" | "warn">("clear");
  // null = el texto es la plantilla (se recalcula sola); un texto = lo editó el titular y ya no se pisa.
  const [editado, setEditado] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  const [correo, setCorreo] = useState("");
  const [evidencia, setEvidencia] = useState(false);
  const [irreversible, setIrreversible] = useState(false);
  const [clave, setClave] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Con 2 avisos el siguiente sería el tercero: toca bloquear, no reactivar con aviso.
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
    // Comprobaciones evidentes (el servidor las repite todas).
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
