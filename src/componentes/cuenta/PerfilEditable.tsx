"use client";

/**
 * Mi cuenta → tarjeta «Perfil» (punto 12, 2026-12-16). En reposo es compacta y de solo lectura (avatar, nombre de
 * usuario, nombre completo); el botón «Editar» va pegado al título. Al pulsarlo (o al llegar desde el lápiz de la barra
 * lateral, ancla `#perfil`) se edita en la misma tarjeta:
 *  - Nombre de usuario: el que se ve en el panel.
 *  - Nombre completo: real, SOLO para moderación (nadie más que el titular lo ve). Cambiarlo pide declarar de nuevo
 *    que es verdadero.
 *  - Avatar: uno prediseñado (femeninos, masculinos o mixtos) o las iniciales. No se suben fotos.
 */
import { useEffect, useRef, useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Avatar } from "@/componentes/ui/Avatar";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Casilla } from "@/componentes/ui/Casilla";
import { useDatos } from "@/datos/fuente";
import { useSesion } from "@/datos/sesion";
import type { CambiosPerfil, EstadoCuenta } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { AVATARES, type GrupoAvatar } from "@/lib/avatares";

const GRUPOS: { grupo: GrupoAvatar; texto: ClaveTexto }[] = [
  { grupo: "calido", texto: "profAvCalido" },
  { grupo: "frio", texto: "profAvFrio" },
  { grupo: "suave", texto: "profAvSuave" },
  { grupo: "jh", texto: "profAvJh" },
];

export function PerfilEditable({
  cuenta,
  alGuardar,
}: {
  cuenta: EstadoCuenta;
  alGuardar(cuenta: EstadoCuenta): void;
}) {
  const { t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const { actualizarPerfil } = useSesion();
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(cuenta.nombre);
  const [completo, setCompleto] = useState(cuenta.nombreCompleto ?? "");
  const [declara, setDeclara] = useState(false);
  const [avatar, setAvatar] = useState<string | null>(cuenta.avatar);
  const [guardando, setGuardando] = useState(false);
  // ¿Ha pulsado Guardar con datos obligatorios sin rellenar? Entonces se señalan los que faltan.
  const [intento, setIntento] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  // Llegar con `#perfil` (lápiz de la barra lateral): se baja hasta aquí y se abre la edición.
  useEffect(() => {
    if (window.location.hash === "#perfil") {
      // Se aplaza un instante para no cambiar el estado dentro del propio efecto.
      const id = window.setTimeout(() => {
        setEditando(true);
        raiz.current?.scrollIntoView?.({ block: "start" });
      }, 0);
      return () => window.clearTimeout(id);
    }
  }, []);

  function empezar() {
    setNombre(cuenta.nombre);
    setCompleto(cuenta.nombreCompleto ?? "");
    setDeclara(false);
    setAvatar(cuenta.avatar);
    setIntento(false);
    setEditando(true);
  }

  const completoCambiado = completo.trim() !== (cuenta.nombreCompleto ?? "");
  const nombreOk = nombre.trim().length >= 1;
  const completoOk = completo.trim().length >= 3;
  const hayCambios =
    nombre.trim() !== cuenta.nombre || completoCambiado || avatar !== cuenta.avatar;
  const declaraOk = !completoCambiado || declara;
  const faltan = !nombreOk || !completoOk || !declaraOk;

  async function guardar() {
    // Con algo obligatorio sin rellenar no se guarda: se señala qué falta (campos marcados y mensaje junto al botón).
    if (faltan) {
      setIntento(true);
      return;
    }
    const cambios: CambiosPerfil = {};
    if (nombre.trim() !== cuenta.nombre) cambios.nombre = nombre.trim();
    if (completoCambiado) {
      cambios.nombreCompleto = completo.trim();
      cambios.declaraIdentidad = true;
    }
    if (avatar !== cuenta.avatar) cambios.avatar = avatar;
    setGuardando(true);
    try {
      const g = await datos.cuenta.cambiarPerfil(cambios);
      alGuardar(g);
      actualizarPerfil({ nombre: g.nombre, avatar: g.avatar });
      setEditando(false);
      avisar(t("profSaved"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div id="perfil" ref={raiz} data-testid="tarjeta-perfil">
      <div className="perfil-cabecera">
        <h2>{t("accProfile")}</h2>
        {!editando && (
          <Boton pequeno variante="primary" onClick={empezar}>
            {t("profEdit")}
          </Boton>
        )}
      </div>

      {!editando ? (
        <div className="perfil-datos">
          <Avatar nombre={cuenta.nombre} avatar={cuenta.avatar} grande />
          <dl>
            <dt>{t("profUserLbl")}</dt>
            <dd>{cuenta.nombre}</dd>
            <dt>{t("profFullLbl")}</dt>
            <dd>
              {cuenta.nombreCompleto ?? <span className="muted">{t("profFullMissing")}</span>}
            </dd>
          </dl>
        </div>
      ) : (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!guardando && hayCambios) void guardar();
          }}
        >
          <div className="perfil-campos">
            <Campo
              etiqueta={t("profUserLbl")}
              value={nombre}
              maxLength={60}
              autoComplete="username"
              onChange={(e) => setNombre(e.target.value)}
              ayuda={t("profUserHint")}
              error={intento && !nombreOk ? t("profErrUser") : undefined}
            />
            <Campo
              etiqueta={t("profFullLbl")}
              value={completo}
              maxLength={100}
              autoComplete="name"
              onChange={(e) => setCompleto(e.target.value)}
              ayuda={t("profFullHint")}
              error={intento && !completoOk ? t("profErrFull") : undefined}
            />
          </div>
          {cuenta.nombreCompleto === null && <Alerta tipo="warn">{t("profFullPending")}</Alerta>}

          <fieldset className="avatar-grupo">
            <legend>{t("profAvatar")}</legend>
            {/* «En uso»: lo que quedará al guardar; cambia al ir pulsando cualquier avatar. */}
            <p className="muted small" style={{ margin: "4px 0 0" }}>
              {t("profInUse")}
            </p>
            <div className="avatar-rejilla avatar-en-uso" data-testid="avatar-en-uso">
              <Avatar nombre={nombre || cuenta.nombre} avatar={avatar} grande />
              {avatar !== null && (
                <Boton pequeno onClick={() => setAvatar(null)}>
                  {t("profUseInitials")}
                </Boton>
              )}
            </div>
            <div role="radiogroup" aria-label={t("profAvatar")}>
              {GRUPOS.map((g) => (
                <div key={g.grupo}>
                  <p className="muted small" style={{ margin: "4px 0 0" }}>
                    {t(g.texto)}
                  </p>
                  <div className="avatar-rejilla">
                    {AVATARES.filter((a) => a.grupo === g.grupo).map((a, i) => (
                      <button
                        key={a.id}
                        type="button"
                        role="radio"
                        aria-checked={avatar === a.id}
                        aria-label={`${t(g.texto)} ${i + 1}`}
                        title={`${t(g.texto)} ${i + 1}`}
                        className="avatar-opcion"
                        onClick={() => setAvatar(a.id)}
                      >
                        <Avatar nombre={nombre} avatar={a.id} />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </fieldset>

          {/* Justo encima de Guardar: así se ve por qué hay que marcarla. */}
          {completoCambiado && (
            <>
              <Casilla checked={declara} onChange={(e) => setDeclara(e.target.checked)}>
                {t("profDeclare")}
              </Casilla>
              {intento && !declaraOk && (
                <p className="perfil-error small" role="alert">
                  {t("profErrDeclare")}
                </p>
              )}
            </>
          )}

          <div className="actions" style={{ border: 0, padding: 0, alignItems: "center" }}>
            <Boton onClick={() => setEditando(false)}>{t("cancel")}</Boton>
            {/* Solo se apaga si no hay nada que guardar; si faltan datos, el botón responde y dice qué falta. */}
            <Boton
              variante="primary"
              type="submit"
              disabled={guardando || !hayCambios}
              aria-describedby={intento && faltan ? "perfil-faltan" : undefined}
            >
              {t("save")}
            </Boton>
            {intento && faltan && (
              <span id="perfil-faltan" className="perfil-error small" role="alert">
                {t("profMissing")}
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
