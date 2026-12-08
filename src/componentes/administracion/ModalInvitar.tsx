"use client";

/**
 * Ventana para INVITAR a una persona (doc 23 §2). El titular (o un administrador con el permiso de
 * invitar) escribe el correo y elige:
 *  - cuántos días valen el enlace y el código para registrarse (de 1 a 7),
 *  - el tipo de cuenta: usuario normal o administrador (con permisos y fecha de caducidad del
 *    permiso, doc 20 §3.10).
 * Se envía un correo con un enlace; el CÓDIGO no va en el correo: se muestra una sola vez después
 * de crear la invitación y se entrega por otro canal.
 */
import { claveDeError } from "@/i18n/errores";
import { useId, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Modal } from "@/componentes/ui/Modal";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { InvitacionConCodigo, PermisoAdmin } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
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
  const [esAdmin, setEsAdmin] = useState(false);
  // Por defecto, quien se invita como administrador puede invitar (lo más habitual).
  const [permisos, setPermisos] = useState<PermisoAdmin[]>(["invitations"]);
  const [caducaRol, setCaducaRol] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    // Comprobaciones previas para dar un mensaje claro sin esperar al servidor.
    if (!correoValido(correo)) return setError("invEmailReq");
    if (esAdmin && permisos.length === 0) return setError("errPermNone");
    setError(null);
    setEnviando(true);
    try {
      onCreada(
        await datos.invitaciones.crear({
          correo,
          nota,
          dias,
          rol: esAdmin ? "admin" : "user",
          permisos: esAdmin ? permisos : [],
          caducaRol: esAdmin && caducaRol !== "" ? caducaRol : null,
        }),
      );
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "limite") setError("invLimit");
      else if (err instanceof ErrorFuente && err.codigo === "ya_registrado")
        setError("invErrRegistered");
      else if (err instanceof ErrorFuente && err.codigo === "correo_bloqueado")
        setError("invErrBlocked");
      else if (err instanceof ErrorFuente && err.codigo === "invitacion_existente")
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
          onChange={(e) => setCorreo(e.target.value)}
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
              <b>{t("roleAdminDeleg")}</b> <span className="muted small">{t("invTypeAdminD")}</span>
            </label>
          </div>
        </div>

        {esAdmin && (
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

        {error && <Alerta tipo="err">{t(error)}</Alerta>}
      </div>
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton type="button" onClick={onCerrar}>
          {t("cancel")}
        </Boton>
        <Boton variante="primary" type="submit" alFinal disabled={enviando}>
          {t("invCreate")}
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
