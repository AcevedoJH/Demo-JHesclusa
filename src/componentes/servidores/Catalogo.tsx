"use client";

/**
 * Catálogo de servidores de la PLATAFORMA: los crea y opera el titular, agrupados por tareas.
 * Se activan con un clic y NO piden declaración de confianza (a diferencia de los externos, doc 12).
 * Los nombres y descripciones los envía el servidor en cada idioma.
 */
import { ErrorCarga } from "@/componentes/ui/ErrorCarga";
import { claveDeError } from "@/i18n/errores";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Etiqueta } from "@/componentes/ui/Etiqueta";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { ModalMultiuso } from "./ModalMultiuso";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { SeccionCatalogo } from "@/datos/tipos";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";

export function Catalogo() {
  const { idioma, t } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const router = useRouter();
  const [secciones, setSecciones] = useState<SeccionCatalogo[] | null>(null);
  const [error, setError] = useState<unknown>(false);
  const [intento, setIntento] = useState(0);
  const [activando, setActivando] = useState<string | null>(null);
  // Servidor multiuso cuya ventana de configuración está abierta (null = ninguna).
  const [configurando, setConfigurando] = useState<string | null>(null);
  const [errorNombre, setErrorNombre] = useState<ClaveTexto | null>(null);

  useEffect(() => {
    let activo = true;
    datos.catalogo
      .listar()
      .then((lista) => {
        if (activo) setSecciones(lista);
      })
      .catch((err) => {
        if (activo) setError(err);
      });
    return () => {
      activo = false;
    };
  }, [datos, intento]);

  async function activar(
    id: string,
    aviso: ClaveTexto = "catActivatedOk",
    nombre?: string,
    modulo?: string,
  ) {
    setActivando(id);
    setErrorNombre(null);
    try {
      const r = await datos.catalogo.activar(id, nombre);
      setSecciones(r.secciones);
      avisar(t(aviso));
      setConfigurando(null);
      // Un servidor multiuso recién creado se abre en su pestaña «Módulos», con la función elegida.
      if (r.servidorId && modulo)
        router.push(`/servers/${r.servidorId}?modulo=${encodeURIComponent(modulo)}`);
    } catch (err) {
      // Los errores del nombre se enseñan junto al campo y la ventana sigue abierta para corregirlo.
      if (nombre !== undefined && err instanceof ErrorFuente && err.codigo === "estado")
        setErrorNombre("multiNameTaken");
      else if (nombre !== undefined && err instanceof ErrorFuente && err.codigo === "validacion")
        setErrorNombre("multiNameInvalid");
      else avisar(t(claveDeError(err)));
    } finally {
      setActivando(null);
    }
  }

  if (error)
    return (
      <ErrorCarga
        mensaje="errLoad"
        error={error}
        onReintentar={() => {
          setError(false);
          setIntento((n) => n + 1);
        }}
      />
    );
  if (secciones === null) {
    return (
      <p className="muted" role="status">
        {t("cargando")}
      </p>
    );
  }

  return (
    <section>
      <p className="muted">{t("catIntro")}</p>
      {secciones.map((seccion) => (
        <div key={seccion.id}>
          <h2 className="cat-seccion">{seccion.titulo[idioma]}</h2>
          {seccion.servidores.map((s) => (
            <Tarjeta
              key={s.id}
              relleno
              className="cat-tarjeta"
              style={{
                display: "flex",
                gap: 12,
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                marginBottom: 16,
              }}
            >
              <div>
                <b>{s.nombre}</b> <Etiqueta estado="online">{t("originPlatform")}</Etiqueta>{" "}
                {s.ejemplo && <Etiqueta estado="pending">{t("multiExample")}</Etiqueta>}
                <div className="muted small">{s.descripcion[idioma]}</div>
              </div>
              {s.configurable ? (
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {s.activado && <Etiqueta estado="online">{t("catActivatedLbl")}</Etiqueta>}
                  <Boton variante="primary" onClick={() => setConfigurando(s.id)}>
                    {t("multiConfigure")}
                  </Boton>
                </div>
              ) : s.activado ? (
                <Etiqueta estado="online">{t("catActivatedLbl")}</Etiqueta>
              ) : (
                <Boton disabled={activando === s.id} onClick={() => activar(s.id)}>
                  {t("catActivate")}
                </Boton>
              )}
            </Tarjeta>
          ))}
        </div>
      ))}

      <ModalMultiuso
        abierto={configurando !== null}
        errorNombre={errorNombre}
        onCerrar={() => {
          setConfigurando(null);
          setErrorNombre(null);
        }}
        ocupado={activando !== null}
        onGuardar={(modulo, nombre) => {
          if (configurando) void activar(configurando, "multiCreated", nombre, modulo);
        }}
      />

      <h2 className="cat-seccion">{t("catSec2")}</h2>
      <Tarjeta relleno style={{ marginBottom: 16 }}>
        <span className="muted">{t("catSoon")}</span>
      </Tarjeta>
      <Alerta tipo="info">{t("catExternalNote")}</Alerta>
    </section>
  );
}
