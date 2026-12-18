"use client";

/**
 * My account → "Profile" card. At rest it is compact and read-only (avatar, user name, full name); the "Edit" button sits next to the title. On pressing it (or on arriving from the sidebar's
 * pencil, anchor `#perfil`) it is edited in the same card:
 *  - User name: the one seen in the panel.
 *  - Full name: real, ONLY for moderation (nobody but the owner sees it). Changing it asks to declare again
 *    that it is true.
 *  - Avatar: a predesigned one (feminine, masculine or mixed) or the initials. No photos are uploaded.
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
  // Did they press Save with mandatory data unfilled? Then the missing ones are pointed out.
  const [intento, setIntento] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  // Arriving with `#perfil` (sidebar pencil): it scrolls down to here and opens editing.
  useEffect(() => {
    if (window.location.hash === "#perfil") {
      // Deferred an instant so as not to change state inside the effect itself.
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
    // With something mandatory unfilled it does not save: what is missing is pointed out (marked fields and a message by the button).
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
            {/* "In use": what will remain on saving; it changes as any avatar is pressed. */}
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

          {/* Right above Save: so it is clear why it must be ticked. */}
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
            {/* It is only disabled if there is nothing to save; if data is missing, the button responds and says what is missing. */}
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
