"use client";

/**
 * Preferences → Approval inbox: which tab the inbox opens with, in what order the
 * publications are seen and whether the last server chosen in each section is remembered. It is stored on the account on
 * changing (`preferences.inbox`); the inbox applies it on opening. The order can also be changed from the list itself.
 */
import { useEffect, useState } from "react";
import { useAviso } from "@/componentes/ui/Avisos";
import { Casilla } from "@/componentes/ui/Casilla";
import { Tarjeta } from "@/componentes/ui/Tarjeta";
import { useDatos } from "@/datos/fuente";
import {
  ORDENES_BANDEJA,
  PESTANAS_INICIALES,
  type OrdenBandeja,
  type PestanaInicial,
  type PreferenciasBandeja,
} from "@/datos/tipos";
import { claveDeError } from "@/i18n/errores";
import type { ClaveTexto } from "@/i18n/es";
import { useTexto } from "@/i18n/proveedor";
import { CLAVE_ORDEN, guardarOrden } from "@/lib/ordenBandeja";

const NOMBRE_PESTANA: Record<PestanaInicial, ClaveTexto> = {
  pending_approval: "tabPending",
  pending: "tabQueue",
  published: "tabPublished",
  rejected: "tabRejected",
  failed: "tabFailed",
  all: "tabAll",
};

export function AjustesBandeja() {
  const t = useTexto();
  const datos = useDatos();
  const avisar = useAviso();
  // null = still loading (the fields stay disabled until what is stored is known).
  const [prefs, setPrefs] = useState<PreferenciasBandeja | null>(null);
  // Connected servers (of all sections) among which the favourite can be chosen.
  const [servidores, setServidores] = useState<{ id: string; nombre: string }[]>([]);

  useEffect(() => {
    let activo = true;
    datos.ajustes
      .obtener()
      .then((a) => activo && setPrefs(a.bandeja))
      .catch(() => undefined);
    datos.servidores
      .secciones()
      .then((lista) => {
        if (activo)
          setServidores(
            lista.flatMap((s) => s.servidores.map((x) => ({ id: x.id, nombre: x.nombre }))),
          );
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [datos]);

  async function guardar(cambios: Partial<PreferenciasBandeja>) {
    const anterior = prefs;
    setPrefs((p) => (p ? { ...p, ...cambios } : p));
    try {
      const g = await datos.ajustes.guardar({ bandeja: cambios });
      setPrefs(g.bandeja);
      guardarOrden(g.bandeja.orden); // device copy, so the inbox opens with it right away
      avisar(t("avSetSaved"));
    } catch (err) {
      setPrefs(anterior);
      avisar(t(claveDeError(err)));
    }
  }

  return (
    <Tarjeta relleno>
      <h2>{t("inboxSetTitle")}</h2>
      <p className="muted small">{t("inboxSetDesc")}</p>
      <div className="form">
        <div className="campos-fila">
          <div className="field">
            <label htmlFor="bandeja-pestana">{t("inboxSetTab")}</label>
            <select
              id="bandeja-pestana"
              value={prefs?.pestanaInicial ?? ""}
              disabled={prefs === null}
              onChange={(e) => void guardar({ pestanaInicial: e.target.value as PestanaInicial })}
            >
              {prefs === null && <option value="" />}
              {PESTANAS_INICIALES.map((x) => (
                <option key={x} value={x}>
                  {t(NOMBRE_PESTANA[x])}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="bandeja-orden">{t("inboxSetSort")}</label>
            <select
              id="bandeja-orden"
              value={prefs?.orden ?? ""}
              disabled={prefs === null}
              onChange={(e) => void guardar({ orden: e.target.value as OrdenBandeja })}
            >
              {prefs === null && <option value="" />}
              {ORDENES_BANDEJA.map((x) => (
                <option key={x} value={x}>
                  {t(CLAVE_ORDEN[x])}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field field-zona">
          <label htmlFor="bandeja-favorito">{t("inboxSetFav")}</label>
          <select
            id="bandeja-favorito"
            value={prefs?.servidorFavorito ?? ""}
            disabled={prefs === null}
            onChange={(e) => void guardar({ servidorFavorito: e.target.value || null })}
          >
            <option value="">{t("inboxSetFavNone")}</option>
            {servidores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
          <p className="muted small">{t("inboxSetFavHint")}</p>
        </div>
        <Casilla
          checked={prefs?.recordarServidor ?? true}
          disabled={prefs === null}
          onChange={(e) => void guardar({ recordarServidor: e.target.checked })}
        >
          {t("inboxSetRemember")}
        </Casilla>
        <p className="muted small">{t("inboxSetHint")}</p>
      </div>
    </Tarjeta>
  );
}
