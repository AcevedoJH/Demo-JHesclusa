"use client";

/**
 * Ventana para GESTIONAR una cuenta (solo el titular; doc 20 §3.10): dar, cambiar o quitar el rol de
 * administrador, elegir sus permisos y, si se quiere, la fecha en la que caduca ese rol (por una
 * semana, un mes o para un trabajo concreto).
 *
 * Se muestra quién es la persona, su rol y cuándo se conectó por última vez, y el REGISTRO de actividad de la
 * cuenta (bajo petición; se anota cada consulta). Nunca su contenido (publicaciones) ni credenciales.
 *
 * Reglas (las comprueba SIEMPRE el servidor; aquí solo se evita pedir lo imposible):
 *  - un administrador necesita al menos un permiso,
 *  - necesita la verificación en dos pasos activada,
 *  - la caducidad, si se pone, es una fecha futura.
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
  /** Cuenta que se gestiona; null = ventana cerrada. */
  usuario: UsuarioListado | null;
  onCerrar: () => void;
  /** Se llama cuando el servidor ya guardó el cambio. */
  onGuardado: (usuario: UsuarioListado) => void;
  /** Se llama cuando el titular aplicó una medida (suspender, reactivar, bloquear, borrar). */
  onMedida: (id: string, resultado: ResultadoMedida) => void;
  /** Se llama cuando el titular revisó una señal de evasión (quedan `pendientes`). */
  onSenales: (id: string, pendientes: number) => void;
  /** Texto de «hace cuánto» se conectó (lo calcula la pantalla para no repetir el reloj). */
  ultimaConexion: (iso: string | null) => string;
  /** Fecha prevista de baja automática por inactividad (12 meses sin conexión; doc 20 D4). */
  bajaPrevista: (iso: string | null) => string;
}

/** Contenido del formulario. Vive dentro del Modal: al cerrarse, su estado se descarta. */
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
  // Qué puede hacer QUIEN MIRA (el servidor lo vuelve a comprobar en cada acción): solo el titular cambia roles, y un
  // delegado actúa únicamente sobre cuentas normales y con «gestionar» en Usuarios.
  const yo = useUsuarioActual();
  const esTitular = yo?.rol === "owner";
  const puedeActuar = !!yo && (esTitular || (cumple(yo, "users_manage") && usuario.rol === "user"));

  const [esAdmin, setEsAdmin] = useState(usuario.rol === "admin");
  const [permisos, setPermisos] = useState<PermisoAdmin[]>(usuario.permisos);
  const [caduca, setCaduca] = useState(usuario.caducaRol ?? "");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  // Sin 2FA o sin ningún permiso no se puede dar el rol de administrador.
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
        {/* Aviso: aquí no se ven sus servidores ni contenidos; el registro de seguridad está más abajo. */}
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
      {/* Fuera del formulario: la ventana de cada medida tiene el suyo y no se anidan. */}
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
      {/* La «key» reinicia el formulario al gestionar otra cuenta. */}
      {usuario && <Formulario key={usuario.id} usuario={usuario} {...resto} />}
    </Modal>
  );
}
