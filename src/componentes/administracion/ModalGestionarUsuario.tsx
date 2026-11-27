"use client";

/**
 * Ventana para GESTIONAR una cuenta (solo el titular; doc 20 §3.10): dar, cambiar o quitar el rol de
 * administrador, elegir sus permisos y, si se quiere, la fecha en la que caduca ese rol (por una
 * semana, un mes o para un trabajo concreto).
 *
 * Por privacidad solo se muestra quién es la persona, su rol y cuándo se conectó por última vez:
 * nunca lo que hace en la plataforma ni sus servidores.
 *
 * Reglas (las comprueba SIEMPRE el servidor; aquí solo se evita pedir lo imposible):
 *  - un administrador necesita al menos un permiso,
 *  - necesita la verificación en dos pasos activada,
 *  - la caducidad, si se pone, es una fecha futura.
 */
import { useId, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import { Modal } from "@/componentes/ui/Modal";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { PermisoAdmin, UsuarioListado } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { sumarDias } from "@/lib/fechas";

interface Props {
  /** Cuenta que se gestiona; null = ventana cerrada. */
  usuario: UsuarioListado | null;
  onCerrar: () => void;
  /** Se llama cuando el servidor ya guardó el cambio. */
  onGuardado: (usuario: UsuarioListado) => void;
  /** Texto de «hace cuánto» se conectó (lo calcula la pantalla para no repetir el reloj). */
  ultimaConexion: (iso: string) => string;
  /** Fecha prevista de baja automática por inactividad (12 meses sin conexión; doc 20 D4). */
  bajaPrevista: (iso: string) => string;
}

/** Los atajos de fecha: días hasta la caducidad (0 = sin caducidad). */
const ATAJOS: { dias: number; texto: ClaveTexto }[] = [
  { dias: 7, texto: "permQ1w" },
  { dias: 30, texto: "permQ1m" },
  { dias: 90, texto: "permQ3m" },
  { dias: 0, texto: "permQNone" },
];

/** Contenido del formulario. Vive dentro del Modal: al cerrarse, su estado se descarta. */
function Formulario({
  usuario,
  onCerrar,
  onGuardado,
  ultimaConexion,
  bajaPrevista,
}: Omit<Props, "usuario"> & { usuario: UsuarioListado }) {
  const { t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const idTipo = useId();

  const [esAdmin, setEsAdmin] = useState(usuario.rol === "admin");
  const [permisos, setPermisos] = useState<PermisoAdmin[]>(usuario.permisos);
  const [caduca, setCaduca] = useState(usuario.caducaRol ?? "");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);
  // «Hoy» se fija al abrir la ventana; la fecha mínima de caducidad es mañana.
  const [manana] = useState(() => sumarDias(new Date(), 1));

  // Sin 2FA o sin ningún permiso no se puede dar el rol de administrador.
  const falta2FA = esAdmin && !usuario.tiene2FA;
  const puedeGuardar = !enviando && (!esAdmin || (usuario.tiene2FA && permisos.length > 0));

  function alternar(permiso: PermisoAdmin, marcado: boolean) {
    setPermisos((previos) =>
      marcado ? [...previos, permiso] : previos.filter((p) => p !== permiso),
    );
  }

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
      });
      onGuardado(guardado);
      avisar(t("usrSaved"));
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "sin_2fa") setError("perm2faMissing");
      else if (err instanceof ErrorFuente && err.codigo === "prohibido") setError("errForbidden");
      else if (err instanceof ErrorFuente && err.codigo === "validacion")
        setError(permisos.length === 0 ? "errPermNone" : "errDateFuture");
      else setError("errGeneric");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={guardar} noValidate>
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
      {/* Aviso de privacidad: el titular no ve la actividad de la persona. */}
      <Alerta tipo="info" style={{ margin: "0 0 12px" }}>
        {t("usrPrivacy")}
      </Alerta>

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
          <div className="card card-pad" style={{ margin: 0 }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>{t("permTitle")}</div>
            <Casilla
              checked={permisos.includes("invitations")}
              onChange={(e) => alternar("invitations", e.target.checked)}
            >
              {t("permInvitations")}
            </Casilla>
            <Casilla
              checked={permisos.includes("moderation")}
              onChange={(e) => alternar("moderation", e.target.checked)}
            >
              {t("permModeration")}
            </Casilla>
            <div style={{ marginTop: 8 }}>
              <Campo
                etiqueta={t("permExpires")}
                type="date"
                min={manana}
                value={caduca}
                onChange={(e) => setCaduca(e.target.value)}
                ayuda={t("permExpiresHint")}
              />
              <div
                style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}
                role="group"
                aria-label={t("permQuick")}
              >
                {ATAJOS.map((a) => (
                  <Boton
                    key={a.texto}
                    pequeno
                    type="button"
                    onClick={() => setCaduca(a.dias > 0 ? sumarDias(new Date(), a.dias) : "")}
                  >
                    {t(a.texto)}
                  </Boton>
                ))}
              </div>
            </div>
            {falta2FA && (
              <Alerta tipo="warn" style={{ margin: "8px 0 0" }}>
                {t("perm2faMissing")}
              </Alerta>
            )}
          </div>
        )}

        {error && error !== "perm2faMissing" && <Alerta tipo="err">{t(error)}</Alerta>}
      </div>

      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton type="button" onClick={onCerrar}>
          {t("cancel")}
        </Boton>
        <Boton variante="primary" type="submit" alFinal disabled={!puedeGuardar}>
          {t("usrSave")}
        </Boton>
      </div>
    </form>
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
