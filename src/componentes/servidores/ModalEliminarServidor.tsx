"use client";

/**
 * Eliminar un servidor (ADR-031): irreversible, con DOS confirmaciones que no se pueden desactivar:
 * 1) lo que se vería afectado (publicaciones pendientes, tokens revocados o recortados) y 2) escribir el nombre exacto.
 */
import { useRecargarSecciones } from "@/componentes/panel/ProveedorSecciones";
import { useEffect, useState } from "react";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { Modal } from "@/componentes/ui/Modal";
import { useDatos } from "@/datos/fuente";
import type { ImpactoEliminarServidor, ServidorMcp } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import { useTexto } from "@/i18n/proveedor";
import { Alerta } from "@/componentes/ui/Alerta";

interface Props {
  abierto: boolean;
  servidor: ServidorMcp;
  onCerrar: () => void;
  /** Se llama cuando el servidor ya está eliminado. */
  onEliminado: () => void;
}

function Contenido({ servidor, onCerrar, onEliminado }: Omit<Props, "abierto">) {
  const t = useTexto();
  const datos = useDatos();
  const recargarSecciones = useRecargarSecciones();
  const [impacto, setImpacto] = useState<ImpactoEliminarServidor | null>(null);
  const [errorImpacto, setErrorImpacto] = useState<unknown>(null);
  const [intento, setIntento] = useState(0);
  const [paso, setPaso] = useState<1 | 2>(1);
  const [nombre, setNombre] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let activo = true;
    datos.servidores
      .impactoEliminar(servidor.id)
      .then((i) => activo && setImpacto(i))
      .catch((err: unknown) => activo && setErrorImpacto(err));
    return () => {
      activo = false;
    };
  }, [datos, servidor.id, intento]);

  async function eliminar() {
    setEnviando(true);
    setError(null);
    try {
      await datos.servidores.eliminar(servidor.id, nombre);
      recargarSecciones();
      onEliminado();
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  if (errorImpacto !== null)
    return (
      <ErrorCarga
        mensaje="srvDeleteImpactErr"
        error={errorImpacto}
        onReintentar={() => {
          setErrorImpacto(null);
          setIntento((n) => n + 1);
        }}
      />
    );
  if (impacto === null)
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );

  if (paso === 1) {
    const tokens = (
      lista: { id: string; nombre: string }[],
      clave: "srvDeleteRevoked" | "srvDeleteTrimmed",
    ) =>
      lista.length > 0 && (
        <>
          <p style={{ margin: "10px 0 4px" }}>{t(clave)}</p>
          <ul style={{ margin: 0 }}>
            {lista.map((k) => (
              <li key={k.id}>{k.nombre}</li>
            ))}
          </ul>
        </>
      );
    return (
      <>
        <p style={{ marginTop: 0 }}>{t("srvDeleteIntro")}</p>
        <ul style={{ margin: 0 }}>
          {impacto.pendientes === null || impacto.enCola === null ? (
            <li>{t("srvDeleteUnknown")}</li>
          ) : (
            <>
              <li>{t("srvDeletePending", { n: impacto.pendientes })}</li>
              <li>{t("srvDeleteQueued", { n: impacto.enCola })}</li>
            </>
          )}
        </ul>
        {tokens(impacto.tokensRevocados, "srvDeleteRevoked")}
        {tokens(impacto.tokensRecortados, "srvDeleteTrimmed")}
        <p className="muted small">{t("srvDeleteKeeps")}</p>
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton onClick={onCerrar}>{t("cancel")}</Boton>
          <Boton variante="danger" alFinal onClick={() => setPaso(2)}>
            {t("srvDeleteContinue")}
          </Boton>
        </div>
      </>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (nombre === servidor.nombre && !enviando) void eliminar();
      }}
      noValidate
    >
      {error !== null && <Alerta tipo="err">{t(claveDeError(error))}</Alerta>}
      <Campo
        etiqueta={t("srvDeleteTypeLabel", { servidor: servidor.nombre })}
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        autoComplete="off"
      />
      <div className="actions" style={{ border: 0, marginTop: 12 }}>
        <Boton onClick={onCerrar}>{t("cancel")}</Boton>
        <Boton
          variante="danger"
          type="submit"
          alFinal
          disabled={nombre !== servidor.nombre || enviando}
        >
          {t("srvDeleteConfirm")}
        </Boton>
      </div>
    </form>
  );
}

export function ModalEliminarServidor({ abierto, servidor, onCerrar, onEliminado }: Props) {
  const t = useTexto();
  return (
    <Modal
      abierto={abierto}
      titulo={t("srvDeleteTitle", { servidor: servidor.nombre })}
      onCerrar={onCerrar}
    >
      <Contenido servidor={servidor} onCerrar={onCerrar} onEliminado={onEliminado} />
    </Modal>
  );
}
