"use client";

/**
 * «Cuentas vinculadas» (BE-15, doc 20 §3.2 bis): las cuentas de Google, Microsoft o GitHub unidas a ESTA cuenta, para
 * entrar sin escribir la contraseña. Aquí SOLO se vincula y desvincula (con la contraseña otra vez: es una acción de
 * seguridad); el acceso con ellas está en la pantalla de entrada.
 *
 *  - Vincular: pide la contraseña, y lleva al navegador al proveedor; al volver, el servidor deja `?social=vinculada`
 *    (o el motivo del fallo) y se muestra aquí.
 *  - Desvincular: pide la contraseña. Si fuera la única forma de entrar (la cuenta no tiene contraseña) no se deja.
 *  - Los proveedores que el servidor aún no tiene activados se muestran como «Aún no disponible».
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Campo } from "@/componentes/ui/Campo";
import { Modal } from "@/componentes/ui/Modal";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { irA } from "@/componentes/estructura/AccesoSocial";
import { ErrorFuente } from "@/datos/errores";
import { useDatos } from "@/datos/fuente";
import { PROVEEDORES_SOCIALES, type CuentasVinculadas, type ProveedorSocial } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { usePreferencias } from "@/i18n/proveedor";
import { mensajeSocial, useRetornoSocial } from "@/lib/retornoSocial";
import { formatearFechaHora } from "@/lib/zonaHoraria";

const NOMBRE: Record<ProveedorSocial, string> = {
  google: "Google",
  microsoft: "Microsoft",
  github: "GitHub",
};

/** Ventana común: pide la contraseña y ejecuta la acción (vincular o desvincular). */
function VentanaConClave({
  titulo,
  texto,
  textoAccion,
  peligro,
  onCerrar,
  onConfirmar,
}: {
  titulo: string;
  texto: string;
  textoAccion: string;
  peligro?: boolean;
  onCerrar: () => void;
  onConfirmar: (clave: string) => Promise<void>;
}) {
  const { t } = usePreferencias();
  const [clave, setClave] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<ClaveTexto | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await onConfirmar(clave);
    } catch (err) {
      // Contraseña incorrecta, proveedor sin activar, última forma de entrar…: cada una con su texto.
      setError(
        err instanceof ErrorFuente && err.codigo === "clave"
          ? "errPwWrong"
          : err instanceof ErrorFuente && err.codigo === "estado"
            ? "linkedLastWay"
            : claveDeError(err),
      );
      setEnviando(false);
    }
  }

  return (
    <Modal abierto titulo={titulo} onCerrar={onCerrar}>
      <form onSubmit={enviar} noValidate>
        <p className="muted small" style={{ marginTop: 0 }}>
          {texto}
        </p>
        <div className="form">
          <Campo
            etiqueta={t("password")}
            type="password"
            autoComplete="current-password"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
          />
          {error && <Alerta tipo="err">{t(error)}</Alerta>}
        </div>
        <div className="actions" style={{ border: 0, marginTop: 12 }}>
          <Boton type="button" onClick={onCerrar}>
            {t("cancel")}
          </Boton>
          <Boton
            variante={peligro ? "danger" : "primary"}
            type="submit"
            alFinal
            disabled={enviando || clave === ""}
          >
            {textoAccion}
          </Boton>
        </div>
      </form>
    </Modal>
  );
}

export function CuentasVinculadasTarjeta() {
  const { t, idioma } = usePreferencias();
  const datos = useDatos();
  const avisar = useAviso();
  const [info, setInfo] = useState<CuentasVinculadas | null>(null);
  const [fallo, setFallo] = useState(false);
  const [accion, setAccion] = useState<{
    tipo: "vincular" | "desvincular";
    p: ProveedorSocial;
  } | null>(null);
  // Resultado de volver del proveedor (`?social=vinculada` o el motivo del fallo).
  const retorno = mensajeSocial(useRetornoSocial());

  const cargar = useCallback(() => {
    datos.cuenta
      .cuentasVinculadas()
      .then((r) => {
        setInfo(r);
        setFallo(false);
      })
      .catch(() => setFallo(true));
  }, [datos]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  if (fallo) return null; // si no se puede cargar, la tarjeta no estorba: el resto de Mi cuenta sigue funcionando
  if (!info) return null;

  const fecha = (iso: string) => formatearFechaHora(iso, idioma);
  const uno = info.cuentas.length === 1;

  return (
    <Tarjeta relleno style={{ marginBottom: 16 }}>
      <h2 style={{ marginTop: 0 }}>{t("linkedTitle")}</h2>
      <p className="muted small">{t("linkedIntro")}</p>
      {retorno && <Alerta tipo={retorno.tipo}>{t(retorno.clave)}</Alerta>}
      {info.cuentas.length === 0 && <p className="small muted">{t("linkedNone")}</p>}
      <ul className="cuenta-sesiones" style={{ marginTop: 8 }}>
        {PROVEEDORES_SOCIALES.map((p) => {
          const c = info.cuentas.find((x) => x.proveedor === p);
          const disponible = info.disponibles.includes(p);
          return (
            <li key={p} data-proveedor={p}>
              <div>
                <strong>{NOMBRE[p]}</strong>
                {c ? (
                  <>
                    <div className="small muted">
                      {c.correo ?? "—"} · {t("linkedOn", { fecha: fecha(c.vinculadaEn) })}
                    </div>
                    <div className="small muted">
                      {c.ultimoUsoEn
                        ? t("linkedLastUsed", { fecha: fecha(c.ultimoUsoEn) })
                        : t("linkedNeverUsed")}
                      {!c.correoVerificado && ` · ${t("linkedUnverified")}`}
                    </div>
                  </>
                ) : (
                  !disponible && <div className="small muted">{t("linkedUnavailable")}</div>
                )}
              </div>
              {c ? (
                <Boton
                  pequeno
                  variante="danger"
                  disabled={uno && !info.tieneContrasena}
                  title={uno && !info.tieneContrasena ? t("linkedLastWay") : undefined}
                  onClick={() => setAccion({ tipo: "desvincular", p })}
                >
                  {t("linkedUnlink")}
                </Boton>
              ) : (
                <Boton
                  pequeno
                  variante="primary"
                  disabled={!disponible}
                  onClick={() => setAccion({ tipo: "vincular", p })}
                >
                  {t("linkedLink")}
                </Boton>
              )}
            </li>
          );
        })}
      </ul>

      {accion?.tipo === "vincular" && (
        <VentanaConClave
          titulo={t("linkedLinkTitle", { proveedor: NOMBRE[accion.p] })}
          texto={t("linkedLinkText", { proveedor: NOMBRE[accion.p] })}
          textoAccion={t("linkedLinkGo", { proveedor: NOMBRE[accion.p] })}
          onCerrar={() => setAccion(null)}
          onConfirmar={async (clave) => {
            const url = await datos.cuenta.iniciarVinculo(accion.p, clave);
            if (url) return irA.ir(url); // el navegador se va al proveedor y vuelve con `?social=`
            // La demostración no sale de la página: ya está vinculada.
            setAccion(null);
            avisar(t("linkedLinkedNow"));
            cargar();
          }}
        />
      )}
      {accion?.tipo === "desvincular" && (
        <VentanaConClave
          titulo={t("linkedUnlinkTitle", { proveedor: NOMBRE[accion.p] })}
          texto={t("linkedUnlinkText", { proveedor: NOMBRE[accion.p] })}
          textoAccion={t("linkedUnlinkGo")}
          peligro
          onCerrar={() => setAccion(null)}
          onConfirmar={async (clave) => {
            setInfo(await datos.cuenta.desvincular(accion.p, clave));
            setAccion(null);
            avisar(t("linkedUnlinked"));
          }}
        />
      )}
    </Tarjeta>
  );
}
