"use client";

/**
 * Reconfirmar un servidor EXTERNO que cambió desde que se firmó (BE-6, paso 6.6). Primero se LEE qué cambió
 * (herramientas añadidas, quitadas y modificadas: solo sus nombres, porque lo demás es texto de un tercero); después
 * se vuelve a firmar la declaración con la contraseña. Las herramientas nuevas quedan bloqueadas hasta que se activen.
 */
import { useEffect, useState, type FormEvent } from "react";
import { ExigeDosFactores } from "@/componentes/cuenta/ExigeDosFactores";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Modal } from "@/componentes/ui/Modal";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { CambiosServidor, ServidorMcp } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias, useTexto } from "@/i18n/proveedor";
import { claveErrorAltaExterna } from "@/lib/erroresAltaExterna";
import { AvisoDeclaracion } from "./AvisoDeclaracion";

interface Props {
  abierto: boolean;
  servidor: ServidorMcp;
  onCerrar: () => void;
  /** Se llama cuando ya se reconfirmó (con el servidor actualizado). */
  onHecho: (servidor: ServidorMcp) => void;
}

function Lista({ titulo, nombres }: { titulo: string; nombres: string[] }) {
  if (nombres.length === 0) return null;
  return (
    <div>
      <b className="small">{titulo}</b>
      <ul style={{ margin: "2px 0 8px 18px", padding: 0 }}>
        {nombres.map((n) => (
          <li key={n} className="mono small">
            {n}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Formulario({ servidor, onCerrar, onHecho }: Omit<Props, "abierto">) {
  const t = useTexto();
  const { idioma } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const [cambios, setCambios] = useState<CambiosServidor | null>(null);
  const [errorCarga, setErrorCarga] = useState<ClaveTexto | null>(null);
  const [acepta, setAcepta] = useState(false);
  const [clave, setClave] = useState("");
  const [error, setError] = useState<ClaveTexto | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let activo = true;
    datos.servidores
      .revisarCambios(servidor.id)
      .then((c) => activo && setCambios(c))
      .catch(
        (err: unknown) => activo && setErrorCarga(claveErrorAltaExterna(err) ?? claveDeError(err)),
      );
    return () => {
      activo = false;
    };
  }, [datos, servidor.id]);

  const puedeAceptar = cambios !== null && acepta && clave.length > 0 && !enviando;

  async function alEnviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    if (!puedeAceptar) return;
    setEnviando(true);
    try {
      const actualizado = await datos.servidores.reconfirmar(servidor.id, { clave, idioma });
      avisar(t("reconfDone"));
      onHecho(actualizado);
      onCerrar();
    } catch (err) {
      const concreto = claveErrorAltaExterna(err);
      if (concreto) setError(concreto);
      else if (err instanceof ErrorFuente && err.codigo === "clave") setError("errReauth");
      else if (err instanceof ErrorFuente && err.codigo === "estado") setError("reconfNotNeeded");
      else setError(claveDeError(err, "errTrust"));
    } finally {
      setEnviando(false);
    }
  }

  if (errorCarga) return <Alerta tipo="err">{t(errorCarga)}</Alerta>;
  if (cambios === null) return <p className="muted">{t("cargando")}</p>;

  const sinCambios =
    cambios.anadidas.length + cambios.quitadas.length + cambios.modificadas.length === 0;
  return (
    <form onSubmit={alEnviar} noValidate>
      {error && <Alerta tipo="err">{t(error)}</Alerta>}
      <div className="form">
        <p style={{ margin: 0 }}>{t("reconfIntro", { servidor: servidor.nombre })}</p>
        <div aria-label={t("reconfChanges")}>
          <Lista titulo={t("reconfAdded")} nombres={cambios.anadidas} />
          <Lista titulo={t("reconfRemoved")} nombres={cambios.quitadas} />
          <Lista titulo={t("reconfModified")} nombres={cambios.modificadas} />
          {sinCambios && <p className="muted">{t("reconfNoDiff")}</p>}
        </div>
        {cambios.anadidas.length > 0 && <Alerta tipo="info">{t("reconfNewBlocked")}</Alerta>}
        <AvisoDeclaracion host={cambios.host} acepta={acepta} onCambioAcepta={setAcepta} />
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
          {t("reconfAccept")}
        </Boton>
      </div>
    </form>
  );
}

export function ModalReconfirmar({ abierto, servidor, onCerrar, onHecho }: Props) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("reconfTitle")} onCerrar={onCerrar}>
      <ExigeDosFactores motivo="need2fa" onCerrar={onCerrar}>
        <Formulario servidor={servidor} onCerrar={onCerrar} onHecho={onHecho} />
      </ExigeDosFactores>
    </Modal>
  );
}
