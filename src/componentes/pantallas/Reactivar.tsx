"use client";

/**
 * REACTIVATE THE ACCOUNT screen. It is seen on signing in with a scheduled deletion: signing in does NOT cancel it (it could
 * be an unintended sign-in, e.g. the phone's automatic sign-in). The person decides:
 *  - "Reactivate account": cancels the deletion and enters the panel.
 *  - "Continue with deletion and sign out": closes this session and the deletion continues.
 * If they close the tab without deciding, the deletion stands.
 */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Alerta } from "@/componentes/ui/Alerta";
import { Boton } from "@/componentes/ui/Boton";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { Marca } from "@/componentes/estructura/Marca";
import { PieLegal } from "@/componentes/estructura/PieLegal";
import { Preferencias } from "@/componentes/estructura/Preferencias";
import { useDatos } from "@/datos/fuente";
import { useSesion } from "@/datos/sesion";
import { claveDeError } from "@/i18n/errores";
import { useTexto } from "@/i18n/proveedor";

export function Reactivar() {
  const t = useTexto();
  const datos = useDatos();
  const router = useRouter();
  const { cerrar } = useSesion();
  const [fecha, setFecha] = useState<string | null>(null);
  const [porInactividad, setPorInactividad] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let activo = true;
    datos.cuenta.obtener().then(
      (c) => {
        if (!activo) return;
        // Without a pending deletion there is nothing to decide: to the panel.
        if (c.bajaProgramadaPara === null) router.replace("/inbox");
        else {
          setFecha(c.bajaProgramadaPara);
          setPorInactividad(c.bajaPorInactividad);
        }
      },
      (e) => activo && setError(e),
    );
    return () => {
      activo = false;
    };
  }, [datos, router]);

  async function reactivar() {
    setOcupado(true);
    try {
      await datos.cuenta.cancelarBaja();
      // Full navigation: discards the limited session's state.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- on purpose (see above)
      window.location.href = "/inbox";
    } catch (e) {
      setError(e);
      setOcupado(false);
    }
  }

  async function salir() {
    setOcupado(true);
    await cerrar();
    router.replace("/login");
  }

  return (
    <main className="login-wrap">
      <Preferencias className="prefs-floating" />
      <Tarjeta className="login" aria-busy={fecha === null && error === null}>
        <Marca enlace />
        <h1 className="login-titulo">{t("reaTitle")}</h1>
        {error !== null && <Alerta tipo="err">{t(claveDeError(error))}</Alerta>}
        {fecha !== null && (
          <>
            <p className="small">
              {t(porInactividad ? "reaTextInactivity" : "reaText", { fecha })}
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Boton variante="primary" onClick={reactivar} disabled={ocupado}>
                {t("reaReactivate")}
              </Boton>
              <Boton onClick={salir} disabled={ocupado}>
                {t("reaKeep")}
              </Boton>
            </div>
          </>
        )}
      </Tarjeta>
      <PieLegal />
    </main>
  );
}
