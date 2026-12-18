"use client";

/**
 * Ventana para INVITAR a una persona (doc 23 §2). El titular (o un administrador con el permiso de
 * invitar) escribe el correo y elige:
 *  - cuántos días valen el enlace y el código para registrarse (de 1 a 7),
 *  - el tipo de cuenta: usuario normal o administrador (con permisos y fecha de caducidad del
 *    permiso, doc 20 §3.10).
 * Se envía un correo con un enlace; el CÓDIGO no va en el correo: se muestra una sola vez después
 * de crear la invitación y se entrega por otro canal.
 *
 * BE-16 bis — correo bloqueado: si el correo es de una cuenta BORRADA antes, el servidor lo detecta al crear la
 * invitación. Solo al titular le devuelve la categoría y la fecha; entonces, y solo entonces, aparece el botón
 * «Levantar el bloqueo y volver a invitar» (motivo + casilla de responsabilidad + contraseña). Si el correo no está
 * bloqueado, o quien invita es un delegado, no aparece nada de esto.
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
  /** Se llama cuando la invitación ya se creó (con su código, que se muestra una sola vez). */
  onCreada: (resultado: InvitacionConCodigo) => void;
}

const DIAS = [1, 2, 3, 4, 5, 6, 7];

/** Contenido del formulario. Vive dentro del Modal: al cerrarse, su estado se descarta. */
function Formulario({ onCerrar, onCreada }: Omit<Props, "abierto">) {
  const { t } = usePreferencias();
  const datos = useDatos();
  const idDias = useId();
  const idTipo = useId();
  const [correo, setCorreo] = useState("");
  const [nota, setNota] = useState("");
  const [dias, setDias] = useState(7);
  const usuario = useUsuarioActual();
  // Solo el titular invita a administradores: un delegado solo puede invitar a usuarios normales (el servidor lo exige).
  const puedeInvitarAdmin = usuario?.rol === "owner";
  const [esAdmin, setEsAdmin] = useState(false);
  // Por defecto, quien se invita como administrador puede invitar (lo más habitual).
  const [permisos, setPermisos] = useState<PermisoAdmin[]>([
    "invitations_send",
    "invitations_manage",
  ]);
  const [caducaRol, setCaducaRol] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  // BE-16 bis: bloqueo DETECTADO por el servidor (solo llega al titular) y el formulario para levantarlo.
  const [bloqueo, setBloqueo] = useState<{ categoria: string; desde: string } | null>(null);
  const [levantando, setLevantando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [responsable, setResponsable] = useState(false);
  const [clave, setClave] = useState("");

  /** Otro correo = otra comprobación: el aviso de bloqueo era solo para el correo anterior. */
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
    // Comprobaciones previas para dar un mensaje claro sin esperar al servidor.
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
          // Si otra pestaña ya lo levantó, no hay nada que levantar: se sigue con la invitación.
          if (!(err instanceof ErrorFuente && err.codigo === "no_existe")) throw err;
        }
        setClave(""); // la confirmación se gasta: otro intento pide escribirla de nuevo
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
        // La detección: con los datos del bloqueo (solo el titular) se ofrece levantarlo; sin ellos, el aviso de siempre.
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
        {/* Caducidad del CÓDIGO de registro: cualquier número de días del 1 al 7. */}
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
