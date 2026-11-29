"use client";

/**
 * Ventana para AÑADIR un servidor MCP EXTERNO (uno que no opera el titular).
 *
 * Como el servidor es de un tercero y no está revisado ni avalado, antes de guardarlo se muestra un
 * AVISO y la persona debe hacer una DECLARACIÓN DE CONFIANZA (doc 12 §3):
 *   - casilla sin premarcar con la dirección exacta,
 *   - confirmación con su contraseña (firma electrónica simple),
 *   - el botón de aceptar está desactivado hasta cumplirlo todo.
 * El servidor guarda un registro de esa declaración (usuario, dirección, texto, IP, fecha).
 */
import { claveDeError } from "@/i18n/errores";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { CampoSecreto } from "@/componentes/ui/CampoSecreto";
import { Casilla } from "@/componentes/ui/Casilla";
import { Modal } from "@/componentes/ui/Modal";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { ServidorMcp } from "@/datos/tipos";
import { useTexto } from "@/i18n/proveedor";
import type { ClaveTexto } from "@/i18n/es";
import { dominioDe } from "@/lib/urlServidor";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  /** Se llama cuando el servidor ya se guardó. */
  onAnadido: (servidor: ServidorMcp) => void;
}

/** Contenido del formulario. Vive dentro del Modal: al cerrarse, su estado se descarta y se limpia solo. */
function Formulario({ onCerrar, onAnadido }: Omit<Props, "abierto">) {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  const [nombre, setNombre] = useState("");
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [acepta, setAcepta] = useState(false);
  const [clave, setClave] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);

  // El dominio (solo HTTPS) que se muestra en el aviso y en la casilla de la declaración.
  const host = dominioDe(url);
  // El botón solo se activa con una dirección HTTPS válida, la casilla marcada y la contraseña escrita.
  const puedeAceptar = host !== "" && acepta && clave.length > 0 && !enviando;

  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    if (!puedeAceptar) return;
    if (nombre.trim() === "" || token.trim() === "") return setError("addServerFields");
    setEnviando(true);
    try {
      const servidor = await datos.servidores.anadir({
        nombre,
        url,
        token,
        confianza: { aceptada: acepta, clave },
      });
      avisar(t("trustOk"));
      onAnadido(servidor);
      onCerrar();
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "url_no_permitida")
        setError("errUrlBlocked");
      // El servidor repite la exigencia del 2FA aunque la interfaz ya la haya comprobado.
      else if (err instanceof ErrorFuente && err.codigo === "sin_2fa") setError("need2fa");
      else if (err instanceof ErrorFuente && err.codigo === "confianza") setError("errTrust");
      else if (err instanceof ErrorFuente && err.codigo === "validacion")
        setError("addServerFields");
      else setError(claveDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={alEnviar} noValidate>
      {error && <Alerta tipo="err">{t(error)}</Alerta>}
      <div className="form">
        <Campo
          etiqueta={t("colName")}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder={t("namePh")}
        />
        <Campo
          etiqueta={t("extUrl")}
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://mcp.ejemplo.org/mcp"
          ayuda={t("urlHint")}
        />
        <CampoSecreto
          etiqueta={t("serverToken")}
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder={t("tokenPh")}
        />

        {/* Aviso de seguridad: se muestra completo (no tras un enlace) antes de la declaración. */}
        <Alerta tipo="warn" style={{ margin: 0 }}>
          <b>{t("trustTitle")}</b>
          <ul style={{ margin: "6px 0 0 18px", padding: 0 }}>
            <li>{t("trust1")}</li>
            <li>{t("trust2")}</li>
            <li>{t("trust3")}</li>
            <li>{t("trust4")}</li>
          </ul>
          <p className="small" style={{ margin: "8px 0 0" }}>
            {t("trustWhere")} <b className="mono">{host || "—"}</b>
          </p>
          <p className="small" style={{ margin: "6px 0 0" }}>
            {t("trustRecord")}
          </p>
        </Alerta>

        <Casilla checked={acepta} onChange={(e) => setAcepta(e.target.checked)}>
          {t("trustCheck")} <b className="mono">{host || "—"}</b>
        </Casilla>
        <Campo
          etiqueta={t("trustPw")}
          type="password"
          autoComplete="current-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />
      </div>
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton onClick={onCerrar}>{t("cancel")}</Boton>
        <Boton variante="primary" type="submit" alFinal disabled={!puedeAceptar}>
          {t("trustAccept")}
        </Boton>
      </div>
    </form>
  );
}

/**
 * Para añadir un servidor EXTERNO la cuenta debe tener la verificación en dos pasos (decisión del
 * titular, doc 20 §3.5 y doc 12 §3.3): ahí se guardan tokens y se envían datos a un tercero.
 * Se comprueba al abrir la ventana; el servidor real lo vuelve a comprobar (`sin_2fa`).
 */
function ConGuardia2FA({ onCerrar, onAnadido }: Omit<Props, "abierto">) {
  const t = useTexto();
  const datos = useDatos();
  const [estado, setEstado] = useState<"cargando" | "si" | "no" | "error">("cargando");
  useEffect(() => {
    let activo = true;
    datos.cuenta
      .obtener()
      .then((c) => activo && setEstado(c.dosFactores ? "si" : "no"))
      .catch(() => activo && setEstado("error"));
    return () => {
      activo = false;
    };
  }, [datos]);

  if (estado === "si") return <Formulario onCerrar={onCerrar} onAnadido={onAnadido} />;
  if (estado === "cargando")
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  if (estado === "error") return <Alerta tipo="err">{t("errLoad")}</Alerta>;
  return (
    <>
      <Alerta tipo="warn">
        {t("need2fa")} <Link href="/account">{t("need2faLink")}</Link>
      </Alerta>
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton onClick={onCerrar}>{t("cancel")}</Boton>
      </div>
    </>
  );
}

export function ModalAnadirServidor({ abierto, onCerrar, onAnadido }: Props) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("addTitle")} onCerrar={onCerrar}>
      <ConGuardia2FA onCerrar={onCerrar} onAnadido={onAnadido} />
    </Modal>
  );
}
