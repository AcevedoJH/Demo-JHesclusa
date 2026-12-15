"use client";

/**
 * Piezas para elegir cuándo caduca un token y con cuánta antelación avisar (2026-12-14):
 *  - `SelectorVigencia`: «Válido por» / «Caduca en» con opciones fijas y «Personalizado…» (nº de días).
 *  - `AvisoAntelacion`: casilla «Avísame cuando esté a punto de caducar» + antelación (3, 7, 14 o 30 días).
 * Las usan el alta del servidor, la configuración de Instagram del multiuso, los ajustes del servidor y la
 * creación de tokens de gateway.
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

/** Una opción fija de vigencia: los días y cómo se escribe («3 meses», «60 días»…). */
export interface OpcionVigencia {
  dias: number;
  meses?: number;
}

/** Valor del selector: una opción fija (`"90"`), «no caduca» (`"never"`) o «personalizado» (`"custom"` + días). */
export interface ValorVigencia {
  opcion: string;
  personalizado: string;
}

/** Vigencia inicial del selector para unos días dados (si no es una opción fija, queda como personalizada). */
export function valorVigenciaDe(dias: number | null, opciones: OpcionVigencia[]): ValorVigencia {
  if (dias === null) return { opcion: "never", personalizado: "" };
  return opciones.some((o) => o.dias === dias)
    ? { opcion: String(dias), personalizado: "" }
    : { opcion: "custom", personalizado: String(dias) };
}

/** Días elegidos: un entero, `null` si «no caduca», o `"invalido"` si lo personalizado no vale. */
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
  // Desplegable CORTO y, si se elige «Personalizado», el nº de días AL LADO (como la zona horaria y el formato de hora).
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

/** Casilla «avísame» + desplegable de antelación (se enseña al marcarla). `dias` = null → casilla sin marcar. */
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
  /** Texto de ayuda bajo la casilla (p. ej. «hace falta la fecha»). */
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
/* Token de Instagram: fecha de emisión + «válido por» + «avísame»                             */
/* ------------------------------------------------------------------------------------------ */

const OPCIONES_INSTAGRAM: OpcionVigencia[] = VIGENCIAS_INSTAGRAM.map((dias) => ({ dias }));

/** «Válido por» inicial del token de Instagram para unos días dados (los de Preferencias o el defecto de siempre). */
export function vigenciaInstagramDe(dias: number): ValorVigencia {
  return valorVigenciaDe(dias, OPCIONES_INSTAGRAM);
}

/** Lo que la persona escribe sobre la caducidad del token de Instagram. */
export interface EstadoCaducidadIg {
  /** Fecha de emisión AAAA-MM-DD ("" = sin anotar). */
  emitido: string;
  vigencia: ValorVigencia;
  /** Antelación del aviso (3, 7, 14 o 30); `null` = sin aviso. */
  aviso: number | null;
}

/** Valores iniciales: lo que ya tiene el servidor o, si es nuevo, «válido por» 60 días y sin aviso. */
/** Opciones fijas de «Caduca en» de un token de gateway: 30 días, 3, 6 y 12 meses. */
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

/** ¿Dos estados dicen lo mismo? (Para apagar «Guardar» mientras no haya nada nuevo que guardar.) */
export function caducidadIgIgual(a: EstadoCaducidadIg, b: EstadoCaducidadIg): boolean {
  return (
    a.emitido === b.emitido &&
    a.aviso === b.aviso &&
    diasDeVigencia(a.vigencia) === diasDeVigencia(b.vigencia)
  );
}

/** ¿Se puede enviar? La vigencia debe ser válida y, para avisar, hace falta la fecha de emisión. */
export function caducidadIgValida(e: EstadoCaducidadIg): boolean {
  const dias = diasDeVigencia(e.vigencia);
  return dias !== "invalido" && dias !== null && (e.aviso === null || e.emitido !== "");
}

/** Lo que se envía al servidor (solo lo necesario; sin fecha no se manda aviso). */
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
