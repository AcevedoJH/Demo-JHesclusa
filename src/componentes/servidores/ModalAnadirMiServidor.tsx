"use client";

/**
 * «Añadir mi servidor»: da de alta un servidor MCP PROPIO de la plataforma (solo la persona titular, con 2FA y su
 * contraseña de nuevo). El servidor comprueba que responde ANTES de guardarlo y cifra direcciones y tokens.
 */
import { useRecargarSecciones } from "@/componentes/panel/ProveedorSecciones";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ExigeDosFactores } from "@/componentes/cuenta/ExigeDosFactores";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { CampoSecreto } from "@/componentes/ui/CampoSecreto";
import { Modal } from "@/componentes/ui/Modal";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import type { ServidorMcp } from "@/datos/tipos";
import {
  aCambiosIg,
  BloqueCaducidadIg,
  caducidadIgValida,
  estadoInicialIg,
  vigenciaInstagramDe,
  type EstadoCaducidadIg,
} from "./CaducidadToken";
import { useTokensPorDefecto } from "./useTokensPorDefecto";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { CATEGORIAS_SERVIDOR, type CategoriaServidor } from "@/lib/categoriasServidor";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  onAnadido: (servidor: ServidorMcp) => void;
}

function Formulario({ onCerrar, onAnadido }: Omit<Props, "abierto">) {
  const t = useTexto();
  const datos = useDatos();
  const recargarSecciones = useRecargarSecciones();
  const avisar = useAviso();
  const [nombre, setNombre] = useState("");
  const [urlAdmin, setUrlAdmin] = useState("");
  const [tokenAdmin, setTokenAdmin] = useState("");
  const [urlMcp, setUrlMcp] = useState("");
  const [tokenMcp, setTokenMcp] = useState("");
  const [slug, setSlug] = useState("");
  const [categoria, setCategoria] = useState<CategoriaServidor>("social");
  const [caducidad, setCaducidad] = useState<EstadoCaducidadIg>(estadoInicialIg());
  // «Válido por» empieza con lo elegido en Preferencias, mientras la persona no lo toque.
  const defectos = useTokensPorDefecto();
  const vigenciaTocada = useRef(false);
  useEffect(() => {
    if (!defectos || vigenciaTocada.current) return;
    setCaducidad((c) => ({ ...c, vigencia: vigenciaInstagramDe(defectos.instagramDias) }));
  }, [defectos]);
  const [clave, setClave] = useState("");
  const [error, setError] = useState<{ clave: ClaveTexto; campo?: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  const puede =
    nombre.trim() !== "" &&
    urlAdmin.trim() !== "" &&
    tokenAdmin !== "" &&
    clave !== "" &&
    caducidadIgValida(caducidad) &&
    !enviando;

  async function alEnviar(e: FormEvent) {
    e.preventDefault();
    if (!puede) return;
    setError(null);
    setEnviando(true);
    try {
      const s = await datos.servidores.registrar({
        nombre,
        urlAdmin: urlAdmin.trim(),
        tokenAdmin,
        ...(urlMcp.trim() !== "" ? { urlMcp: urlMcp.trim() } : {}),
        ...(tokenMcp !== "" ? { tokenMcp } : {}),
        ...(slug.trim() !== "" ? { slug: slug.trim() } : {}),
        categoria,
        ...(caducidad.emitido !== "" ? { tokenEmitidoEn: caducidad.emitido } : {}),
        tokenValidoDias: aCambiosIg(caducidad).validoDias ?? 60,
        ...(aCambiosIg(caducidad).avisoDias != null
          ? { tokenAvisoDias: aCambiosIg(caducidad).avisoDias }
          : {}),
        clave,
      });
      avisar(t("mineOk"));
      recargarSecciones();
      onAnadido(s);
      onCerrar();
    } catch (err) {
      if (err instanceof ErrorFuente && err.codigo === "servidor_no_valido")
        setError({ clave: "errMineInvalid", campo: err.detalle?.campo ?? "—" });
      else if (err instanceof ErrorFuente && err.codigo === "estado")
        setError({ clave: "errMineExists" });
      else if (err instanceof ErrorFuente && err.codigo === "validacion")
        setError({ clave: "errMineFields" });
      else setError({ clave: claveDeError(err) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={alEnviar} noValidate>
      {error && (
        <Alerta tipo="err">
          {t(error.clave, error.campo ? { campo: error.campo } : undefined)}
        </Alerta>
      )}
      <p className="muted" style={{ marginTop: 0 }}>
        {t("mineIntro")}
      </p>
      <div className="form">
        <Campo etiqueta={t("colName")} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo
          etiqueta={t("mineAdminUrl")}
          value={urlAdmin}
          onChange={(e) => setUrlAdmin(e.target.value)}
          ayuda={t("mineAdminUrlHint")}
        />
        <CampoSecreto
          etiqueta={t("mineAdminToken")}
          value={tokenAdmin}
          onChange={(e) => setTokenAdmin(e.target.value)}
        />
        <Campo
          etiqueta={t("mineMcpUrl")}
          value={urlMcp}
          onChange={(e) => setUrlMcp(e.target.value)}
        />
        <CampoSecreto
          etiqueta={t("mineMcpToken")}
          value={tokenMcp}
          onChange={(e) => setTokenMcp(e.target.value)}
        />
        <Campo etiqueta={t("mineSlug")} value={slug} onChange={(e) => setSlug(e.target.value)} />
        <div className="field">
          <label htmlFor="mine-cat">{t("srvCategory")}</label>
          <select
            id="mine-cat"
            value={categoria}
            onChange={(e) => setCategoria(e.target.value as CategoriaServidor)}
          >
            {CATEGORIAS_SERVIDOR.map((c) => (
              <option key={c} value={c}>
                {t(`cat_${c}` as const)}
              </option>
            ))}
          </select>
        </div>
        <BloqueCaducidadIg
          id="mine-cad"
          valor={caducidad}
          onChange={(c) => {
            if (c.vigencia !== caducidad.vigencia) vigenciaTocada.current = true;
            setCaducidad(c);
          }}
        />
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
        <Boton variante="primary" type="submit" alFinal disabled={!puede}>
          {t("mineAdd")}
        </Boton>
      </div>
    </form>
  );
}

export function ModalAnadirMiServidor({ abierto, onCerrar, onAnadido }: Props) {
  const t = useTexto();
  return (
    <Modal abierto={abierto} titulo={t("mineTitle")} onCerrar={onCerrar}>
      <ExigeDosFactores motivo="need2fa" onCerrar={onCerrar}>
        <Formulario onCerrar={onCerrar} onAnadido={onAnadido} />
      </ExigeDosFactores>
    </Modal>
  );
}
