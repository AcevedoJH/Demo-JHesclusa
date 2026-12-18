"use client";

/**
 * Window to INVITE a person. The owner (or an administrator with the
 * invite permission) types the email and chooses:
 *  - how many days the link and code are valid for signing up (1 to 7),
 *  - the account type: regular user or administrator (with permissions and permission
 *    expiry date).
 * An email with a link is sent; the CODE is not in the email: it is shown once after
 * creating the invitation and handed over through another channel.
 *
 * Blocked email: if the email belongs to a previously DELETED account, the server detects it on creating the
 * invitation. Only the owner is returned the category and date; then, and only then, the button
 * "Lift the block and invite again" appears (reason + responsibility checkbox + password). If the email is not
 * blocked, or the inviter is a delegate, none of this appears.
 */
import { claveDeError } from "@/i18n/errores";
import { useId, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { AreaTexto } from "@/componentes/ui/AreaTexto";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import { Modal } from "@/componentes/ui/Modal";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import { useUsuarioActual } from "@/datos/sesion";
import type { InvitacionConCodigo, PermisoAdmin } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { claveDeCategoria } from "@/lib/categoriasModeracion";
import { correoValido } from "@/lib/validaciones";
import { CamposPermisos } from "./CamposPermisos";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  /** Called when the invitation has been created (with its code, shown only once). */
  onCreada: (resultado: InvitacionConCodigo) => void;
}

const DIAS = [1, 2, 3, 4, 5, 6, 7];

/** Form content. It lives inside the Modal: on closing, its state is discarded. */
function Formulario({ onCerrar, onCreada }: Omit<Props, "abierto">) {
  const { t } = usePreferencias();
  const datos = useDatos();
  const idDias = useId();
  const idTipo = useId();
  const [correo, setCorreo] = useState("");
  const [nota, setNota] = useState("");
  const [dias, setDias] = useState(7);
  const usuario = useUsuarioActual();
  // Only the owner invites administrators: a delegate can only invite regular users (the server demands it).
  const puedeInvitarAdmin = usuario?.rol === "owner";
  const [esAdmin, setEsAdmin] = useState(false);
  // By default, whoever is invited as an administrator can invite (the most common case).
  const [permisos, setPermisos] = useState<PermisoAdmin[]>([
    "invitations_send",
    "invitations_manage",
  ]);
  const [caducaRol, setCaducaRol] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Block DETECTED by the server (it only reaches the owner) and the form to lift it.
  const [bloqueo, setBloqueo] = useState<{ categoria: string; desde: string } | null>(null);
  const [levantando, setLevantando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [responsable, setResponsable] = useState(false);
  const [clave, setClave] = useState("");

  /** Another email = another check: the block notice was only for the previous email. */
  function cambiarCorreo(valor: string) {
    setCorreo(valor);
    if (bloqueo) {
      setBloqueo(null);
      setLevantando(false);
      setMotivo("");
      setResponsable(false);
      setClave("");
      setError(null);
    }
  }

  const crear = () =>
    datos.invitaciones.crear({
      correo,
      nota,
      dias,
      rol: esAdmin ? "admin" : "user",
      permisos: esAdmin ? permisos : [],
      caducaRol: esAdmin && caducaRol !== "" ? caducaRol : null,
    });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    // Prior checks to give a clear message without waiting for the server.
    if (!correoValido(correo)) return setError("invEmailReq");
    if (esAdmin && permisos.length === 0) return setError("errPermNone");
    if (levantando) {
      if (motivo.trim().length < 10) return setError("unbErrReason");
      if (!responsable) return setError("unbErrResp");
      if (clave === "") return setError("unbErrAuth");
    }
    setError(null);
    setEnviando(true);
    try {
      if (levantando) {
        try {
          await datos.invitaciones.desbloquearCorreo(correo, motivo.trim(), clave);
        } catch (err) {
          // If another tab already lifted it, there is nothing to lift: one continues with the invitation.
          if (!(err instanceof ErrorFuente && err.codigo === "no_existe")) throw err;
        }
        setClave(""); // the confirmation is spent: another attempt asks to type it again
      }
      onCreada(await crear());
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "limite") setError("invLimit");
      else if (err instanceof ErrorFuente && err.codigo === "ya_registrado")
        setError("invErrRegistered");
      else if (err instanceof ErrorFuente && err.codigo === "clave" && levantando)
        setError("unbErrAuth");
      else if (err instanceof ErrorFuente && err.codigo === "validacion" && levantando)
        setError("unbErrReason");
      else if (err instanceof ErrorFuente && err.codigo === "correo_bloqueado") {
        // The detection: with the block's data (owner only) lifting it is offered; without them, the usual notice.
        if (err.detalle.bloqueo) setBloqueo(err.detalle.bloqueo);
        else setError("invErrBlocked");
      } else if (err instanceof ErrorFuente && err.codigo === "invitacion_existente")
        setError("invErrExists");
      else if (err instanceof ErrorFuente && err.codigo === "validacion") setError("errDateFuture");
      else setError(claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} noValidate>
      <p className="muted small">{t("invHow")}</p>
      <div className="form">
        <Campo
          etiqueta={t("email")}
          type="email"
          autoComplete="off"
          placeholder="persona@ejemplo.com"
          value={correo}
          onChange={(e) => cambiarCorreo(e.target.value)}
        />
        <Campo
          etiqueta={t("invNote")}
          maxLength={80}
          placeholder={t("invNotePh")}
          value={nota}
          onChange={(e) => setNota(e.target.value)}
        />
        {/* Expiry of the sign-up CODE: any number of days from 1 to 7. */}
        <div className="field">
          <label htmlFor={idDias}>{t("invExpires")}</label>
          <select id={idDias} value={dias} onChange={(e) => setDias(Number(e.target.value))}>
            {DIAS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <div className="hint">
            <span>{t("invDays")}</span>
          </div>
        </div>

        {puedeInvitarAdmin && (
          <div role="radiogroup" aria-labelledby={`${idTipo}-t`}>
            <div id={`${idTipo}-t`} style={{ fontWeight: 600, marginBottom: 4 }}>
              {t("invType")}
            </div>
            <div className="check">
              <input
                id={`${idTipo}-user`}
                type="radio"
                name={`${idTipo}-tipo`}
                checked={!esAdmin}
                onChange={() => setEsAdmin(false)}
              />
              <label htmlFor={`${idTipo}-user`}>
                <b>{t("roleUser")}</b> <span className="muted small">{t("invTypeUserD")}</span>
              </label>
            </div>
            <div className="check">
              <input
                id={`${idTipo}-admin`}
                type="radio"
                name={`${idTipo}-tipo`}
                checked={esAdmin}
                onChange={() => setEsAdmin(true)}
              />
              <label htmlFor={`${idTipo}-admin`}>
                <b>{t("roleAdminDeleg")}</b>{" "}
                <span className="muted small">{t("invTypeAdminD")}</span>
              </label>
            </div>
          </div>
        )}

        {esAdmin && puedeInvitarAdmin && (
          <CamposPermisos
            permisos={permisos}
            onPermisos={setPermisos}
            caduca={caducaRol}
            onCaduca={setCaducaRol}
          >
            <p className="hint small" style={{ margin: "6px 0 0" }}>
              {t("perm2fa")}
            </p>
          </CamposPermisos>
        )}

        {bloqueo && (
          <Alerta tipo="warn">
            <p style={{ margin: 0 }}>
              {t("unbDetected", { d: bloqueo.desde, c: t(claveDeCategoria(bloqueo.categoria)) })}
            </p>
            <p className="small" style={{ margin: "6px 0 0" }}>
              {t("unbOnlyOwner")}
            </p>
            {!levantando && (
              <div style={{ marginTop: 8 }}>
                <Boton type="button" pequeno onClick={() => setLevantando(true)}>
                  {t("unbOpen")}
                </Boton>
              </div>
            )}
          </Alerta>
        )}

        {bloqueo && levantando && (
          <>
            <AreaTexto
              etiqueta={t("unbReason")}
              ayuda={t("unbReasonHint")}
              rows={3}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={500}
            />
            <Casilla checked={responsable} onChange={(e) => setResponsable(e.target.checked)}>
              {t("unbResp")}
            </Casilla>
            <Campo
              etiqueta={t("msPw")}
              type="password"
              autoComplete="current-password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
            />
          </>
        )}

        {error && <Alerta tipo="err">{t(error)}</Alerta>}
      </div>
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton type="button" onClick={onCerrar}>
          {t("cancel")}
        </Boton>
        <Boton
          variante={levantando ? "danger" : "primary"}
          type="submit"
          alFinal
          disabled={enviando}
        >
          {t(levantando ? "unbConfirm" : "invCreate")}
        </Boton>
      </div>
    </form>
  );
}

export function ModalInvitar({ abierto, ...resto }: Props) {
  const { t } = usePreferencias();
  return (
    <Modal abierto={abierto} titulo={t("invTitle")} onCerrar={resto.onCerrar}>
      <Formulario {...resto} />
    </Modal>
  );
}
