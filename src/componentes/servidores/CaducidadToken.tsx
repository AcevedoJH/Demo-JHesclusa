"use client";

/**
 * Pieces to choose when a token expires and how far ahead to warn:
 *  - `SelectorVigencia`: "Valid for" / "Expires in" with fixed options and "Custom…" (number of days).
 *  - `AvisoAntelacion`: checkbox "Warn me when it is about to expire" + lead time (3, 7, 14 or 30 days).
 * They are used by server registration, the multipurpose Instagram configuration, the server settings and
 * gateway token creation.
 */
import { Casilla } from "@/componentes/ui/Casilla";
import {
  ANTELACIONES_AVISO,
  ANTELACION_AVISO_DEFECTO,
  MAX_VIGENCIA_DIAS,
  VIGENCIA_INSTAGRAM_DEFECTO,
  VIGENCIAS_GATEWAY,
  VIGENCIAS_INSTAGRAM,
  type CaducidadInstagram,
} from "@/datos/tipos";
import { Campo } from "@/componentes/ui/Campo";
import { useTexto } from "@/i18n/proveedor";

/** A fixed validity option: the days and how it is written ("3 months", "60 days"…). */
export interface OpcionVigencia {
  dias: number;
  meses?: number;
}

/** Selector value: a fixed option (`"90"`), "does not expire" (`"never"`) or "custom" (`"custom"` + days). */
export interface ValorVigencia {
  opcion: string;
  personalizado: string;
}

/** Initial validity of the selector for given days (if it is not a fixed option, it stays as custom). */
export function valorVigenciaDe(dias: number | null, opciones: OpcionVigencia[]): ValorVigencia {
  if (dias === null) return { opcion: "never", personalizado: "" };
  return opciones.some((o) => o.dias === dias)
    ? { opcion: String(dias), personalizado: "" }
    : { opcion: "custom", personalizado: String(dias) };
}

/** Days chosen: an integer, `null` if "does not expire", or `"invalido"` if the custom value is not valid. */
export function diasDeVigencia(v: ValorVigencia): number | null | "invalido" {
  if (v.opcion === "never") return null;
  const n = v.opcion === "custom" ? Number(v.personalizado) : Number(v.opcion);
  return v.personalizado.trim() === "" && v.opcion === "custom"
    ? "invalido"
    : Number.isInteger(n) && n >= 1 && n <= MAX_VIGENCIA_DIAS
      ? n
      : "invalido";
}

export function SelectorVigencia({
  id,
  etiqueta,
  opciones,
  permitirNunca,
  valor,
  onChange,
  deshabilitado,
}: {
  id: string;
  etiqueta: string;
  opciones: OpcionVigencia[];
  permitirNunca: boolean;
  valor: ValorVigencia;
  onChange: (v: ValorVigencia) => void;
  deshabilitado?: boolean;
}) {
  const t = useTexto();
  const malo = valor.opcion === "custom" && diasDeVigencia(valor) === "invalido";
  // SHORT dropdown and, if "Custom" is chosen, the number of days BESIDE it (like the time zone and time format).
  return (
    <div className="campos-fila">
      <div className="field field-vigencia">
        <label htmlFor={id}>{etiqueta}</label>
        <select
          id={id}
          value={valor.opcion}
          disabled={deshabilitado}
          onChange={(e) => onChange({ ...valor, opcion: e.target.value })}
        >
          {opciones.map((o) => (
            <option key={o.dias} value={o.dias}>
              {o.meses ? t("expMonthsOpt", { n: o.meses }) : t("expDaysOpt", { n: o.dias })}
            </option>
          ))}
          {permitirNunca && <option value="never">{t("expNever")}</option>}
          <option value="custom">{t("expCustom")}</option>
        </select>
      </div>
      {valor.opcion === "custom" && (
        <div className="field field-dias">
          <label htmlFor={`${id}-dias`}>{t("expCustomDays")}</label>
          <input
            id={`${id}-dias`}
            type="number"
            min={1}
            max={MAX_VIGENCIA_DIAS}
            inputMode="numeric"
            value={valor.personalizado}
            disabled={deshabilitado}
            aria-invalid={malo || undefined}
            onChange={(e) => onChange({ ...valor, personalizado: e.target.value })}
          />
        </div>
      )}
      {malo && (
        <p className="error small" role="alert" style={{ flexBasis: "100%", margin: 0 }}>
          {t("expBadDays")}
        </p>
      )}
    </div>
  );
}

/** "Warn me" checkbox + lead-time dropdown (shown on ticking it). `dias` = null → unticked checkbox. */
export function AvisoAntelacion({
  id,
  dias,
  onChange,
  deshabilitado,
  nota,
}: {
  id: string;
  dias: number | null;
  onChange: (dias: number | null) => void;
  deshabilitado?: boolean;
  /** Help text under the checkbox (e.g. "the date is needed"). */
  nota?: string;
}) {
  const t = useTexto();
  return (
    <div className="form">
      <Casilla
        checked={dias !== null}
        disabled={deshabilitado}
        onChange={(e) => onChange(e.target.checked ? ANTELACION_AVISO_DEFECTO : null)}
      >
        {t("expWarnChk")}
      </Casilla>
      {nota && <p className="muted small">{nota}</p>}
      {dias !== null && (
        <div className="field field-corto">
          <label htmlFor={id}>{t("expWarnLead")}</label>
          <select
            id={id}
            value={dias}
            disabled={deshabilitado}
            onChange={(e) => onChange(Number(e.target.value))}
          >
            {ANTELACIONES_AVISO.map((n) => (
              <option key={n} value={n}>
                {n === 30 ? t("expWarnOpt30") : t("expWarnOpt", { n })}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Instagram token: issue date + "valid for" + "warn me" */
/* ------------------------------------------------------------------------------------------ */

const OPCIONES_INSTAGRAM: OpcionVigencia[] = VIGENCIAS_INSTAGRAM.map((dias) => ({ dias }));

/** Initial "valid for" of the Instagram token for given days (those from Preferences or the usual default). */
export function vigenciaInstagramDe(dias: number): ValorVigencia {
  return valorVigenciaDe(dias, OPCIONES_INSTAGRAM);
}

/** What the person writes about the Instagram token's expiry. */
export interface EstadoCaducidadIg {
  /** Issue date YYYY-MM-DD ("" = not noted). */
  emitido: string;
  vigencia: ValorVigencia;
  /** Warning lead time (3, 7, 14 or 30); `null` = no warning. */
  aviso: number | null;
}

/** Initial values: what the server already has or, if new, "valid for" 60 days and no warning. */
/** Fixed options of a gateway token's "Expires in": 30 days, 3, 6 and 12 months. */
export const OPCIONES_CADUCIDAD_GATEWAY: OpcionVigencia[] = VIGENCIAS_GATEWAY.map((dias) =>
  dias === 30 ? { dias } : { dias, meses: dias === 365 ? 12 : dias / 30 },
);

export function estadoInicialIg(
  s: {
    tokenEmitidoEn?: string | null;
    tokenValidoDias?: number;
    tokenAvisoDias?: number | null;
  } = {},
): EstadoCaducidadIg {
  return {
    emitido: s.tokenEmitidoEn ?? "",
    vigencia: valorVigenciaDe(s.tokenValidoDias ?? VIGENCIA_INSTAGRAM_DEFECTO, OPCIONES_INSTAGRAM),
    aviso: s.tokenAvisoDias ?? null,
  };
}

/** Do two states say the same? (To turn "Save" off while there is nothing new to save.) */
export function caducidadIgIgual(a: EstadoCaducidadIg, b: EstadoCaducidadIg): boolean {
  return (
    a.emitido === b.emitido &&
    a.aviso === b.aviso &&
    diasDeVigencia(a.vigencia) === diasDeVigencia(b.vigencia)
  );
}

/** Can it be sent? The validity must be valid and, to warn, the issue date is needed. */
export function caducidadIgValida(e: EstadoCaducidadIg): boolean {
  const dias = diasDeVigencia(e.vigencia);
  return dias !== "invalido" && dias !== null && (e.aviso === null || e.emitido !== "");
}

/** What is sent to the server (only what is needed; without a date no warning is sent). */
export function aCambiosIg(e: EstadoCaducidadIg): CaducidadInstagram {
  const dias = diasDeVigencia(e.vigencia);
  return {
    ...(e.emitido !== "" ? { emitidoEn: e.emitido } : {}),
    ...(typeof dias === "number" ? { validoDias: dias } : {}),
    avisoDias: e.emitido !== "" ? e.aviso : null,
  };
}

export function BloqueCaducidadIg({
  id,
  valor,
  onChange,
  deshabilitado,
}: {
  id: string;
  valor: EstadoCaducidadIg;
  onChange: (v: EstadoCaducidadIg) => void;
  deshabilitado?: boolean;
}) {
  const t = useTexto();
  return (
    <div className="form">
      <Campo
        etiqueta={t("expIssuedLbl")}
        type="date"
        value={valor.emitido}
        disabled={deshabilitado}
        ayuda={t("expIssuedHelp")}
        onChange={(e) => onChange({ ...valor, emitido: e.target.value })}
      />
      <SelectorVigencia
        id={`${id}-vigencia`}
        etiqueta={t("expValidFor")}
        opciones={OPCIONES_INSTAGRAM}
        permitirNunca={false}
        valor={valor.vigencia}
        deshabilitado={deshabilitado}
        onChange={(vigencia) => onChange({ ...valor, vigencia })}
      />
      <AvisoAntelacion
        id={`${id}-aviso`}
        dias={valor.aviso}
        deshabilitado={deshabilitado}
        nota={valor.aviso !== null && valor.emitido === "" ? t("expWarnNeedsDate") : undefined}
        onChange={(aviso) => onChange({ ...valor, aviso })}
      />
    </div>
  );
}
