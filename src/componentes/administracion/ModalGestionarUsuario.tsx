"use client";

/**
 * Window to MANAGE an account (owner only): give, change or remove the
 * administrator role, choose its permissions and, if wanted, the date that role expires (for a
 * week, a month or a specific job).
 *
 * It shows who the person is, their role and when they last connected, and the account's activity
 * LOG (on request; each query is recorded). Never their content (publications) nor credentials.
 *
 * Rules (ALWAYS checked by the server; here only the impossible is avoided):
 *  - an administrator needs at least one permission,
 *  - they need two-step verification enabled,
 *  - the expiry, if given, is a future date.
 */
import { claveDeError } from "@/i18n/errores";
import { useId, useState, type FormEvent } from "react";
import { CamposPermisos } from "@/componentes/administracion/CamposPermisos";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Modal } from "@/componentes/ui/Modal";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import { useUsuarioActual } from "@/datos/sesion";
import { cumple } from "@/lib/permisos";
import type { PermisoAdmin, ResultadoMedida, UsuarioListado } from "@/datos/tipos";
import { RegistroCuenta } from "./RegistroCuenta";
import { ReiniciarDosFactores } from "./ReiniciarDosFactores";
import { SeccionMedidas } from "./SeccionMedidas";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";

interface Props {
  /** Account being managed; null = window closed. */
  usuario: UsuarioListado | null;
  onCerrar: () => void;
  /** Called when the server has already saved the change. */
  onGuardado: (usuario: UsuarioListado) => void;
  /** Called when the owner applied a measure (suspend, reactivate, block, delete). */
  onMedida: (id: string, resultado: ResultadoMedida) => void;
  /** Called when the owner reviewed an evasion signal (`pendientes` remain). */
  onSenales: (id: string, pendientes: number) => void;
  /** "How long ago" text of the last connection (computed by the screen so as not to repeat the clock). */
  ultimaConexion: (iso: string | null) => string;
  /** Planned date of automatic deletion for inactivity (12 months without connecting). */
  bajaPrevista: (iso: string | null) => string;
}

/** Form content. It lives inside the Modal: on closing, its state is discarded. */
function Formulario({
  usuario,
  onCerrar,
  onGuardado,
  onMedida,
  onSenales,
  ultimaConexion,
  bajaPrevista,
}: Omit<Props, "usuario"> & { usuario: UsuarioListado }) {
  const { t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const idTipo = useId();
  // What WHOEVER LOOKS can do (the server checks again on each action): only the owner changes roles, and a
  // delegate acts only on regular accounts and with "manage" on Users.
  const yo = useUsuarioActual();
  const esTitular = yo?.rol === "owner";
  const puedeActuar = !!yo && (esTitular || (cumple(yo, "users_manage") && usuario.rol === "user"));

  const [esAdmin, setEsAdmin] = useState(usuario.rol === "admin");
  const [permisos, setPermisos] = useState<PermisoAdmin[]>(usuario.permisos);
  const [caduca, setCaduca] = useState(usuario.caducaRol ?? "");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Without 2FA or without any permission the administrator role cannot be given.
  const falta2FA = esAdmin && !usuario.tiene2FA;
  const puedeGuardar =
    !enviando && clave !== "" && (!esAdmin || (usuario.tiene2FA && permisos.length > 0));

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!puedeGuardar) return;
    setError(null);
    setEnviando(true);
    try {
      const guardado = await datos.usuarios.cambiarRol(usuario.id, {
        rol: esAdmin ? "admin" : "user",
        permisos: esAdmin ? permisos : [],
        caduca: esAdmin && caduca !== "" ? caduca : null,
        clave,
      });
      onGuardado(guardado);
      avisar(t("usrSaved"));
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "clave") setError("msErrAuth");
      else if (err instanceof ErrorFuente && err.codigo === "sin_2fa") setError("perm2faMissing");
      else if (err instanceof ErrorFuente && err.codigo === "prohibido") setError("errForbidden");
      else if (err instanceof ErrorFuente && err.codigo === "validacion")
        setError(permisos.length === 0 ? "errPermNone" : "errDateFuture");
      else setError(claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <form onSubmit={guardar} noValidate>
        {esTitular && (
          <p className="small" style={{ margin: "0 0 4px" }}>
            <b>{t("profFullLbl")}</b>:{" "}
            {usuario.nombreCompleto ?? <span className="muted">{t("profFullMissing")}</span>}{" "}
            <span className="muted">({t("usrFullOnlyMod")})</span>
          </p>
        )}
        <p className="small" style={{ margin: "0 0 4px" }}>
          <b>{t("email")}</b>: <span className="mono">{usuario.correo}</span>
        </p>
        <p className="small" style={{ margin: "0 0 4px" }}>
          <b>{t("usrJoined")}</b>: {usuario.alta} · <b>{t("usrLast")}</b>:{" "}
          {ultimaConexion(usuario.ultimaConexion)}
        </p>
        <p className="small muted" style={{ margin: "0 0 10px" }}>
          {t("usrAuto", { d: bajaPrevista(usuario.ultimaConexion) })}
        </p>
        {/* Notice: their servers and contents are not seen here; the security log is further down. */}
        <Alerta tipo="info" style={{ margin: "0 0 12px" }}>
          {t("usrPrivacy")}
        </Alerta>

        {!esTitular && (
          <>
            {!puedeActuar && (
              <Alerta tipo="info" style={{ margin: "0 0 12px" }}>
                {t(usuario.rol !== "user" ? "usrAdminAccount" : "usrReadOnly")}
              </Alerta>
            )}
            <div className="actions" style={{ border: 0, marginTop: 12 }}>
              <Boton type="button" onClick={onCerrar}>
                {t("cancel")}
              </Boton>
            </div>
          </>
        )}

        {esTitular && (
          <div className="form">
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
                  <b>{t("roleUser")}</b>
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
                  <b>{t("roleAdminDeleg")}</b>
                </label>
              </div>
            </div>

            {esAdmin && (
              <CamposPermisos
                permisos={permisos}
                onPermisos={setPermisos}
                caduca={caduca}
                onCaduca={setCaduca}
              >
                {falta2FA && (
                  <Alerta tipo="warn" style={{ margin: "8px 0 0" }}>
                    {t("perm2faMissing")}
                  </Alerta>
                )}
              </CamposPermisos>
            )}

            <Campo
              etiqueta={t("msPw")}
              type="password"
              autoComplete="current-password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
            />

            {error && error !== "perm2faMissing" && <Alerta tipo="err">{t(error)}</Alerta>}
          </div>
        )}

        {esTitular && (
          <div className="actions" style={{ border: 0, marginTop: 12 }}>
            <Boton type="button" onClick={onCerrar}>
              {t("cancel")}
            </Boton>
            <Boton variante="primary" type="submit" alFinal disabled={!puedeGuardar}>
              {t("usrSave")}
            </Boton>
          </div>
        )}
      </form>
      {/* Outside the form: each measure's window has its own and they do not nest. */}
      {puedeActuar && <ReiniciarDosFactores usuario={usuario} onReiniciado={onGuardado} />}
      {puedeActuar && <RegistroCuenta id={usuario.id} />}
      <SeccionMedidas usuario={usuario} onMedida={onMedida} onSenales={onSenales} />
    </>
  );
}

export function ModalGestionarUsuario({ usuario, ...resto }: Props) {
  const { t } = usePreferencias();
  return (
    <Modal
      abierto={usuario !== null}
      titulo={usuario?.nombre ?? t("usrManage")}
      onCerrar={resto.onCerrar}
    >
      {/* The "key" resets the form when managing another account. */}
      {usuario && <Formulario key={usuario.id} usuario={usuario} {...resto} />}
    </Modal>
  );
}
