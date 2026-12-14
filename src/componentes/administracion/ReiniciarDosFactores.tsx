"use client";

/**
 * Reinicio de la verificación en dos pasos de una cuenta (solo el titular). Es el caso de soporte típico:
 * la persona perdió el dispositivo y los códigos de recuperación. El titular comprueba su identidad fuera
 * del panel y aquí confirma con su contraseña; el servidor borra la clave, cierra las sesiones y avisa.
 */
import { useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { UsuarioListado } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";

interface Props {
  usuario: UsuarioListado;
  onReiniciado: (usuario: UsuarioListado) => void;
}

export function ReiniciarDosFactores({ usuario, onReiniciado }: Props) {
  const { t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const [abierto, setAbierto] = useState(false);
  const [clave, setClave] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);

  // El titular no se toca (su 2FA es obligatorio).
  if (usuario.rol === "owner") return null;

  async function reiniciar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      onReiniciado(await datos.usuarios.reiniciarDosFactores(usuario.id, clave));
      avisar(t("tfaResetDone"));
      setAbierto(false);
      setClave("");
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "clave") setError("msErrAuth");
      else if (err instanceof ErrorFuente && err.codigo === "prohibido") setError("errForbidden");
      else setError(claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section style={{ marginTop: 16 }} data-testid="reinicio-2fa">
      <h3 style={{ margin: "0 0 6px" }}>{t("tfaResetTitle")}</h3>
      {!usuario.tiene2FA ? (
        <p className="small muted">{t("tfaResetNone")}</p>
      ) : !abierto ? (
        <>
          <p className="small">
            {usuario.metodo2FA === "email" ? t("tfaResetMethodEmail") : t("tfaResetMethodApp")}
          </p>
          <p className="small">{t("tfaResetText")}</p>
          <Boton type="button" onClick={() => setAbierto(true)}>
            {t("tfaResetBtn")}
          </Boton>
        </>
      ) : (
        <form onSubmit={reiniciar} noValidate>
          <p className="small">{t("tfaResetText")}</p>
          <div className="form">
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
            <Boton type="button" onClick={() => setAbierto(false)}>
              {t("cancel")}
            </Boton>
            <Boton variante="danger" type="submit" alFinal disabled={enviando || clave === ""}>
              {t("tfaResetConfirm")}
            </Boton>
          </div>
        </form>
      )}
    </section>
  );
}
