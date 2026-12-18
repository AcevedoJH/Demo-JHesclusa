"use client";

/**
 * Preferences → Default expiry of new tokens: with what expiry and warning the
 * form is filled in when creating a gateway token and how long ("valid for") a new Instagram token lasts.
 * It is only the initial value: each token can be created with another expiry. It does not touch existing ones.
 * It is stored with the button (custom days are typed by hand, not stored key by key).
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Boton } from "@/componentes/ui/Boton";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import { VIGENCIAS_INSTAGRAM, type PreferenciasTokens } from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import { useTexto } from "@/i18n/proveedor";
import {
  AvisoAntelacion,
  diasDeVigencia,
  OPCIONES_CADUCIDAD_GATEWAY,
  SelectorVigencia,
  valorVigenciaDe,
  vigenciaInstagramDe,
  type ValorVigencia,
} from "./CaducidadToken";

const OPCIONES_IG = VIGENCIAS_INSTAGRAM.map((dias) => ({ dias }));

export function AjustesTokens() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // null = still loading.
  const [guardado, setGuardado] = useState<PreferenciasTokens | null>(null);
  const [gateway, setGateway] = useState<ValorVigencia>(
    valorVigenciaDe(90, OPCIONES_CADUCIDAD_GATEWAY),
  );
  const [aviso, setAviso] = useState<number | null>(null);
  const [instagram, setInstagram] = useState<ValorVigencia>(vigenciaInstagramDe(60));
  const [guardando, setGuardando] = useState(false);

  function cargar(p: PreferenciasTokens) {
    setGuardado(p);
    setGateway(valorVigenciaDe(p.gatewayDias, OPCIONES_CADUCIDAD_GATEWAY));
    setAviso(p.gatewayAvisoDias);
    setInstagram(valorVigenciaDe(p.instagramDias, OPCIONES_IG));
  }

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && cargar(a.tokens))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

  const diasGateway = diasDeVigencia(gateway);
  const diasIg = diasDeVigencia(instagram);
  const valido = diasGateway !== "invalido" && typeof diasIg === "number";
  // Without an expiry there is no possible warning.
  const avisoFinal = diasGateway === null ? null : aviso;
  const cambiado =
    guardado !== null &&
    valido &&
    (diasGateway !== guardado.gatewayDias ||
      avisoFinal !== guardado.gatewayAvisoDias ||
      diasIg !== guardado.instagramDias);

  async function guardar() {
    if (!valido) return;
    setGuardando(true);
    try {
      const g = await datos.ajustes.guardar({
        tokens: { gatewayDias: diasGateway, gatewayAvisoDias: avisoFinal, instagramDias: diasIg },
      });
      cargar(g.tokens);
      avisar(t("avSetSaved"));
    } catch (err) {
      avisar(t(claveDeError(err)));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Tarjeta relleno>
      <h2>{t("tokDefTitle")}</h2>
      <p className="muted small">{t("tokDefDesc")}</p>
      <div className="form">
        <h3>{t("tokDefGateway")}</h3>
        <SelectorVigencia
          id="def-gateway"
          etiqueta={t("expExpiresIn")}
          opciones={OPCIONES_CADUCIDAD_GATEWAY}
          permitirNunca
          valor={gateway}
          deshabilitado={guardado === null}
          onChange={setGateway}
        />
        {diasGateway !== null && (
          <AvisoAntelacion
            id="def-aviso"
            dias={aviso}
            deshabilitado={guardado === null}
            onChange={setAviso}
          />
        )}
        <h3>{t("tokDefInstagram")}</h3>
        <SelectorVigencia
          id="def-instagram"
          etiqueta={t("expValidFor")}
          opciones={OPCIONES_IG}
          permitirNunca={false}
          valor={instagram}
          deshabilitado={guardado === null}
          onChange={setInstagram}
        />
        <div>
          <Boton
            variante="primary"
            type="button"
            disabled={!cambiado || guardando}
            onClick={() => void guardar()}
          >
            {t("tokDefSave")}
          </Boton>
        </div>
        <p className="muted small">{t("tokDefHint")}</p>
      </div>
    </Tarjeta>
  );
}
