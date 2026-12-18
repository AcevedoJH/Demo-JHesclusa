/**
 * The person's NEW preferences, all stored together in the `preferencias` (jsonb) column of
 * `ajustes_usuario`. They are organised by topic ("notices" = notices…) so each improvement to Settings adds its corner
 * without a new migration. ALL the validation lives here: what arrives from outside is checked field by field and whatever
 * is missing is filled with the default (the safe side: keep warning).
 *
 *   notices.muted_types         inbox notice types the person does not want to see
 *   notices.token_alerts        expiry notices for tokens? `instagram` (the server's token) and `gateway` (connection
 *                               tokens). OFF by default; they switch on by themselves when saving a server or a token with
 *                               "notify me". How far ahead it warns is decided by each server/token (3, 7, 14 or 30 days).
 *   notices.email_server_down   email when one of their servers has been down ≥ 60 min? (yes by default)
 *   notices.email_server_down_servers  for WHICH ones: `null` = all their servers (default, also those they add later) or a
 *                               list of server ids (only those; up to 100). A list is never empty (to warn about
 *                               nothing, the switch is turned off).
 *   notices.publication_failed_email  email when a publication/send FAILS: `instant` (default) or `off`. No daily digest
 *                               (owner's decision: it saves email quota; everything is visible in the panel)
 *   security.idle_timeout_minutes  signs out after so many minutes without activity (15, 60, 480) or `null` = never (default)
 *   security.password_change_sessions  what to do with the sessions when changing the password, to PRE-SELECT in the form: `all`
 *                               (default: closes all, this one too), `others` (closes the rest and stays here) or `none`
 *                               (keeps all). It is only the option that comes ticked: the person confirms it when changing.
 *   security.new_device_alert   "new sign-in" email when signing in from a browser we do not know? (yes by default; the
 *                               entry is recorded in the audit trail anyway and shows in "My account activity")
 *   pause.active / pause.until  general pause ("holiday mode"): while active nothing new is approved and the multipurpose
 *                               servers stay paused in the MCP. `until` = last day of the pause (YYYY-MM-DD, in
 *                               their time zone) or `null` = until they lift it by hand. After that day it ends by itself.
 *   appearance.theme / language  chosen theme (`light`, `dark`, `system`) and language (`es`, `en`); `null` = nothing stored
 *                               (the device's is used). This way the chosen look follows the person to any device.
 *   accessibility.*             reduce_motion (no animations), high_contrast, text_size (`normal`, `large`,
 *                               `xlarge`) and density (`comfortable`, `compact`). They follow the person to any device.
 *   inbox.sort / initial_tab / remember_server  approval inbox: list order (`auto`, `publish_asc`,
 *                               `publish_desc`, `created_desc`, `created_asc`), the tab it opens on (`pending_approval`
 *                               by default) and whether the last server chosen in each section is remembered (yes by default).
 *   inbox.favorite_server       favourite server (id) with which sections where it is connected always open; `null` = none.
 *                               It is only a preference: if the server no longer exists or is not in that section, it is ignored without error.
 *   tokens.gateway_expiry_days / gateway_warn_days / instagram_valid_days  DEFAULT values when creating a gateway token
 *                               (expires in N days or `null` = never; default 90; warn 3, 7, 14 or 30 days ahead or `null` = no warning)
 *                               and when registering an Instagram token ("valid for" N days; default 60). They only fill in the form.
 *   display.time_zone           IANA time zone in which they see dates and which decides what day "today" is
 *                               for them (end of the general pause; default Europe/Madrid)
 *   display.time_format         time format: `auto` (by language), `24h` or `12h`
 */
import { eq } from "drizzle-orm";
import { ajustesUsuario } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

/** A server id has this shape (UUID or another short identifier): only letters, digits and hyphens. */
function idServidorValido(v: unknown): v is string {
  return typeof v === "string" && v.length >= 1 && v.length <= 64 && /^[A-Za-z0-9_-]+$/.test(v);
}

/** Inbox notice types that can be muted (the same ones `avisos/servicio.ts` generates). */
export const TIPOS_AVISO = [
  "two_factor_missing",
  "server_offline",
  "jobs_failed",
  "mcp_admin_token_old",
  "mcp_admin_token_no_date",
  "mcp_rotation_unfinished",
  "inactivity_unnotified",
] as const;
export type TipoAvisoSilenciable = (typeof TIPOS_AVISO)[number];

/** Possible lead time of an expiry notice (each server or token chooses it when saving). */
export const DIAS_ANTELACION_AVISO = [3, 7, 14, 30] as const;
export type AlertasToken = { instagram: boolean; gateway: boolean };

export const MODOS_CORREO_FALLO = ["instant", "off"] as const;
export type ModoCorreoFallo = (typeof MODOS_CORREO_FALLO)[number];

export type PreferenciasAvisos = {
  muted_types: TipoAvisoSilenciable[];
  token_alerts: AlertasToken;
  email_server_down: boolean;
  email_server_down_servers: string[] | null;
  publication_failed_email: ModoCorreoFallo;
};

export const MAX_SERVIDORES_AVISO_CAIDA = 100;

/** Should this person be written to if THIS server has been down more than an hour? */
export function avisarCaidaDe(p: PreferenciasApi, servidorId: string): boolean {
  const n = p.notices;
  return (
    n.email_server_down &&
    (n.email_server_down_servers === null || n.email_server_down_servers.includes(servidorId))
  );
}

export const FORMATOS_HORA = ["auto", "24h", "12h"] as const;
export type FormatoHora = (typeof FORMATOS_HORA)[number];
export const ZONA_POR_DEFECTO = "Europe/Madrid";

export type PreferenciasPantalla = {
  time_zone: string;
  time_format: FormatoHora;
};

/** Minutes of inactivity after which the session is closed (the person chooses; `null` = never). */
export const MINUTOS_INACTIVIDAD = [15, 30, 60, 480, 720, 1440] as const;
export const MODOS_SESIONES_CLAVE = ["all", "others", "none"] as const;
export type ModoSesionesClave = (typeof MODOS_SESIONES_CLAVE)[number];

export type PreferenciasSeguridad = {
  /** What comes ticked when changing the password: close all (default), close the others or keep them. */
  password_change_sessions: ModoSesionesClave;
  idle_timeout_minutes: number | null;
  /** Email when signing in from a new device? (yes by default) */
  new_device_alert: boolean;
};

/** General pause: `until` is the LAST day of the pause (inclusive) in the person's zone; `null` = no date. */
export type PreferenciasPausa = { active: boolean; until: string | null };

export const TEMAS = ["light", "dark", "system"] as const;
export const IDIOMAS = ["es", "en"] as const;
export type PreferenciasAspecto = {
  theme: (typeof TEMAS)[number] | null;
  language: (typeof IDIOMAS)[number] | null;
};

export const TAMANOS_TEXTO = ["normal", "large", "xlarge"] as const;
export const DENSIDADES = ["comfortable", "compact"] as const;
export type PreferenciasAccesibilidad = {
  reduce_motion: boolean;
  high_contrast: boolean;
  text_size: (typeof TAMANOS_TEXTO)[number];
  density: (typeof DENSIDADES)[number];
};

export const ORDENES_BANDEJA = [
  "auto",
  "publish_asc",
  "publish_desc",
  "created_desc",
  "created_asc",
] as const;
export const PESTANAS_INICIALES = [
  "pending_approval",
  "pending",
  "published",
  "rejected",
  "failed",
  "all",
] as const;
export type PreferenciasBandeja = {
  sort: (typeof ORDENES_BANDEJA)[number];
  initial_tab: (typeof PESTANAS_INICIALES)[number];
  remember_server: boolean;
  /** Favourite server (id) with which sections open; `null` = none. An id that no longer exists is ignored. */
  favorite_server: string | null;
};

export const MAX_VIGENCIA_DIAS = 3650;
export const ANTELACIONES_AVISO_TOKEN = [3, 7, 14, 30] as const;
export type PreferenciasTokens = {
  gateway_expiry_days: number | null;
  gateway_warn_days: number | null;
  instagram_valid_days: number;
};

export type PreferenciasApi = {
  tokens: PreferenciasTokens;
  inbox: PreferenciasBandeja;
  accessibility: PreferenciasAccesibilidad;
  appearance: PreferenciasAspecto;
  pause: PreferenciasPausa;
  notices: PreferenciasAvisos;
  display: PreferenciasPantalla;
  security: PreferenciasSeguridad;
};

/** Is it an IANA time zone this system knows ("Europe/Madrid", "UTC"…)? */
export function fechaValida(f: unknown): f is string {
  if (typeof f !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const d = new Date(`${f}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
}

/** Today's date (YYYY-MM-DD) in a time zone. */
export function hoyEnZona(instante: Date, zona: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instante);
}

/** Is the general pause in effect right now? (active and the chosen last day has not passed). */
export function pausaVigente(p: PreferenciasApi, ahora: Date = new Date()): boolean {
  if (!p.pause.active) return false;
  return p.pause.until === null || hoyEnZona(ahora, p.display.time_zone) <= p.pause.until;
}

export function zonaHorariaValida(z: unknown): z is string {
  if (
    typeof z !== "string" ||
    z.length > 64 ||
    !/^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+){0,2}$/.test(z)
  )
    return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: z });
    return true;
  } catch {
    return false;
  }
}

/** Hour (0–23) of an instant in a time zone. */
export function horaEnZona(instante: Date, zona: string): number {
  const h = new Intl.DateTimeFormat("en-GB", {
    timeZone: zona,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instante);
  return Number(h.find((p) => p.type === "hour")?.value ?? 0);
}

/** Stored list of ids (or `null` = all): anything that is not a valid non-empty list means "all". */
function listaDeServidores(v: unknown): string[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const ids = v.filter(
    (x): x is string => typeof x === "string" && x.length > 0 && x.length <= 200,
  );
  return ids.length === 0 ? null : [...new Set(ids)].slice(0, MAX_SERVIDORES_AVISO_CAIDA);
}

/** What is accepted when saving: only what changes, by topic. */
/** `muted_types` and `publication_failed_email` arrive as free text: `aplicarCambios` checks each value. */
export interface CambiosPreferenciasApi {
  notices?: Partial<
    Omit<
      PreferenciasAvisos,
      "muted_types" | "publication_failed_email" | "token_alerts" | "email_server_down_servers"
    >
  > & {
    email_server_down_servers?: string[] | null;
    muted_types?: string[];
    publication_failed_email?: string;
    token_alerts?: Partial<AlertasToken>;
  };
  /** They arrive as free text: `aplicarCambios` checks each value. */
  display?: { time_zone?: string; time_format?: string };
  security?: {
    idle_timeout_minutes?: number | null;
    new_device_alert?: boolean;
    password_change_sessions?: string;
  };
  pause?: { active?: boolean; until?: string | null };
  appearance?: { theme?: string | null; language?: string | null };
  tokens?: {
    gateway_expiry_days?: number | null;
    gateway_warn_days?: number | null;
    instagram_valid_days?: number;
  };
  inbox?: {
    sort?: string;
    initial_tab?: string;
    remember_server?: boolean;
    favorite_server?: string | null;
  };
  accessibility?: {
    reduce_motion?: boolean;
    high_contrast?: boolean;
    text_size?: string;
    density?: string;
  };
}

/** Validation error: it carries the field (the route turns it into `422 validation_failed`). */
export class ErrorPreferenciasNoValidas extends Error {
  constructor(public readonly campo: string) {
    super(`Preferencia no válida: ${campo}`);
    this.name = "ErrorPreferenciasNoValidas";
  }
}

export const PREFERENCIAS_POR_DEFECTO: PreferenciasApi = {
  notices: {
    muted_types: [],
    token_alerts: { instagram: false, gateway: false },
    email_server_down: true,
    email_server_down_servers: null,
    publication_failed_email: "instant",
  },
  display: { time_zone: ZONA_POR_DEFECTO, time_format: "auto" },
  security: {
    idle_timeout_minutes: null,
    new_device_alert: true,
    password_change_sessions: "all",
  },
  pause: { active: false, until: null },
  appearance: { theme: null, language: null },
  accessibility: {
    reduce_motion: false,
    high_contrast: false,
    text_size: "normal",
    density: "comfortable",
  },
  inbox: {
    sort: "auto",
    initial_tab: "pending_approval",
    remember_server: true,
    favorite_server: null,
  },
  tokens: { gateway_expiry_days: 90, gateway_warn_days: null, instagram_valid_days: 60 },
};

const diasValidos = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_VIGENCIA_DIAS;

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Normalises what is stored (it may be missing or half-filled): the unknown is ignored, what is missing takes the default. */
export function normalizarPreferencias(crudo: unknown): PreferenciasApi {
  const raiz = esObjeto(crudo) ? crudo : {};
  const av = esObjeto(raiz["notices"]) ? raiz["notices"] : {};
  const silenciados = Array.isArray(av["muted_types"])
    ? TIPOS_AVISO.filter((t) => (av["muted_types"] as unknown[]).includes(t))
    : [];
  const al = esObjeto(av["token_alerts"]) ? av["token_alerts"] : {};
  const pa = esObjeto(raiz["display"]) ? raiz["display"] : {};
  const se = esObjeto(raiz["security"]) ? raiz["security"] : {};
  const ap = esObjeto(raiz["appearance"]) ? raiz["appearance"] : {};
  const pz = esObjeto(raiz["pause"]) ? raiz["pause"] : {};
  const ac = esObjeto(raiz["accessibility"]) ? raiz["accessibility"] : {};
  const ib = esObjeto(raiz["inbox"]) ? raiz["inbox"] : {};
  const tk = esObjeto(raiz["tokens"]) ? raiz["tokens"] : {};
  const pausaActiva = pz["active"] === true;
  const zona = zonaHorariaValida(pa["time_zone"]) ? pa["time_zone"] : ZONA_POR_DEFECTO;
  const hasta = pausaActiva && fechaValida(pz["until"]) ? pz["until"] : null;
  // Once the chosen last day has passed, the pause ends by itself: so what is read is already what is in force.
  const caducada = hasta !== null && hasta < hoyEnZona(new Date(), zona);
  return {
    tokens: {
      // Stored `null` = "does not expire"; if it is missing or odd, the default (90 days) applies.
      gateway_expiry_days:
        tk["gateway_expiry_days"] === null
          ? null
          : diasValidos(tk["gateway_expiry_days"])
            ? tk["gateway_expiry_days"]
            : 90,
      gateway_warn_days: (ANTELACIONES_AVISO_TOKEN as readonly unknown[]).includes(
        tk["gateway_warn_days"],
      )
        ? (tk["gateway_warn_days"] as number)
        : null,
      instagram_valid_days: diasValidos(tk["instagram_valid_days"])
        ? tk["instagram_valid_days"]
        : 60,
    },
    inbox: {
      sort: (ORDENES_BANDEJA as readonly unknown[]).includes(ib["sort"])
        ? (ib["sort"] as PreferenciasBandeja["sort"])
        : "auto",
      initial_tab: (PESTANAS_INICIALES as readonly unknown[]).includes(ib["initial_tab"])
        ? (ib["initial_tab"] as PreferenciasBandeja["initial_tab"])
        : "pending_approval",
      remember_server: ib["remember_server"] !== false,
      favorite_server: idServidorValido(ib["favorite_server"]) ? ib["favorite_server"] : null,
    },
    accessibility: {
      reduce_motion: ac["reduce_motion"] === true,
      high_contrast: ac["high_contrast"] === true,
      text_size: (TAMANOS_TEXTO as readonly unknown[]).includes(ac["text_size"])
        ? (ac["text_size"] as PreferenciasAccesibilidad["text_size"])
        : "normal",
      density: (DENSIDADES as readonly unknown[]).includes(ac["density"])
        ? (ac["density"] as PreferenciasAccesibilidad["density"])
        : "comfortable",
    },
    appearance: {
      theme: (TEMAS as readonly unknown[]).includes(ap["theme"])
        ? (ap["theme"] as PreferenciasAspecto["theme"])
        : null,
      language: (IDIOMAS as readonly unknown[]).includes(ap["language"])
        ? (ap["language"] as PreferenciasAspecto["language"])
        : null,
    },
    pause: { active: pausaActiva && !caducada, until: caducada ? null : hasta },
    security: {
      idle_timeout_minutes: (MINUTOS_INACTIVIDAD as readonly unknown[]).includes(
        se["idle_timeout_minutes"],
      )
        ? (se["idle_timeout_minutes"] as number)
        : null,
      new_device_alert: se["new_device_alert"] !== false,
      password_change_sessions: (MODOS_SESIONES_CLAVE as readonly unknown[]).includes(
        se["password_change_sessions"],
      )
        ? (se["password_change_sessions"] as ModoSesionesClave)
        : "all",
    },
    display: {
      time_zone: zonaHorariaValida(pa["time_zone"]) ? pa["time_zone"] : ZONA_POR_DEFECTO,
      time_format: (FORMATOS_HORA as readonly unknown[]).includes(pa["time_format"])
        ? (pa["time_format"] as FormatoHora)
        : "auto",
    },
    notices: {
      muted_types: [...silenciados],
      token_alerts: { instagram: al["instagram"] === true, gateway: al["gateway"] === true },
      email_server_down:
        typeof av["email_server_down"] === "boolean" ? av["email_server_down"] : true,
      email_server_down_servers: listaDeServidores(av["email_server_down_servers"]),
      publication_failed_email: (MODOS_CORREO_FALLO as readonly unknown[]).includes(
        av["publication_failed_email"],
      )
        ? (av["publication_failed_email"] as ModoCorreoFallo)
        : "instant",
    },
  };
}

/** Validates the received changes and applies them over the current preferences. Throws `ErrorPreferenciasNoValidas`. */
export function aplicarCambios(
  actuales: PreferenciasApi,
  cambios: CambiosPreferenciasApi,
): PreferenciasApi {
  let seguridad = actuales.security;
  const sg = cambios.security;
  if (sg?.idle_timeout_minutes !== undefined) {
    const m = sg.idle_timeout_minutes;
    if (m !== null && !(MINUTOS_INACTIVIDAD as readonly unknown[]).includes(m))
      throw new ErrorPreferenciasNoValidas("preferences.security.idle_timeout_minutes");
    seguridad = { ...seguridad, idle_timeout_minutes: m };
  }
  if (sg?.new_device_alert !== undefined) {
    if (typeof sg.new_device_alert !== "boolean")
      throw new ErrorPreferenciasNoValidas("preferences.security.new_device_alert");
    seguridad = { ...seguridad, new_device_alert: sg.new_device_alert };
  }
  if (sg?.password_change_sessions !== undefined) {
    if (!(MODOS_SESIONES_CLAVE as readonly unknown[]).includes(sg.password_change_sessions))
      throw new ErrorPreferenciasNoValidas("preferences.security.password_change_sessions");
    seguridad = {
      ...seguridad,
      password_change_sessions: sg.password_change_sessions as ModoSesionesClave,
    };
  }
  let aspecto = actuales.appearance;
  const asp = cambios.appearance;
  if (asp !== undefined) {
    aspecto = { ...aspecto };
    if (asp.theme !== undefined) {
      if (asp.theme !== null && !(TEMAS as readonly string[]).includes(asp.theme))
        throw new ErrorPreferenciasNoValidas("preferences.appearance.theme");
      aspecto.theme = asp.theme as PreferenciasAspecto["theme"];
    }
    if (asp.language !== undefined) {
      if (asp.language !== null && !(IDIOMAS as readonly string[]).includes(asp.language))
        throw new ErrorPreferenciasNoValidas("preferences.appearance.language");
      aspecto.language = asp.language as PreferenciasAspecto["language"];
    }
  }
  let accesibilidad = actuales.accessibility;
  const acc = cambios.accessibility;
  if (acc !== undefined) {
    accesibilidad = { ...accesibilidad };
    for (const campo of ["reduce_motion", "high_contrast"] as const) {
      const v = acc[campo];
      if (v === undefined) continue;
      if (typeof v !== "boolean")
        throw new ErrorPreferenciasNoValidas(`preferences.accessibility.${campo}`);
      accesibilidad[campo] = v;
    }
    if (acc.text_size !== undefined) {
      if (!(TAMANOS_TEXTO as readonly string[]).includes(acc.text_size))
        throw new ErrorPreferenciasNoValidas("preferences.accessibility.text_size");
      accesibilidad.text_size = acc.text_size as PreferenciasAccesibilidad["text_size"];
    }
    if (acc.density !== undefined) {
      if (!(DENSIDADES as readonly string[]).includes(acc.density))
        throw new ErrorPreferenciasNoValidas("preferences.accessibility.density");
      accesibilidad.density = acc.density as PreferenciasAccesibilidad["density"];
    }
  }
  let tokens = actuales.tokens;
  const tk = cambios.tokens;
  if (tk !== undefined) {
    tokens = { ...tokens };
    if (tk.gateway_expiry_days !== undefined) {
      if (tk.gateway_expiry_days !== null && !diasValidos(tk.gateway_expiry_days))
        throw new ErrorPreferenciasNoValidas("preferences.tokens.gateway_expiry_days");
      tokens.gateway_expiry_days = tk.gateway_expiry_days;
    }
    if (tk.gateway_warn_days !== undefined) {
      if (
        tk.gateway_warn_days !== null &&
        !(ANTELACIONES_AVISO_TOKEN as readonly unknown[]).includes(tk.gateway_warn_days)
      )
        throw new ErrorPreferenciasNoValidas("preferences.tokens.gateway_warn_days");
      tokens.gateway_warn_days = tk.gateway_warn_days;
    }
    if (tk.instagram_valid_days !== undefined) {
      if (!diasValidos(tk.instagram_valid_days))
        throw new ErrorPreferenciasNoValidas("preferences.tokens.instagram_valid_days");
      tokens.instagram_valid_days = tk.instagram_valid_days;
    }
  }
  let bandeja = actuales.inbox;
  const bd = cambios.inbox;
  if (bd !== undefined) {
    bandeja = { ...bandeja };
    if (bd.sort !== undefined) {
      if (!(ORDENES_BANDEJA as readonly string[]).includes(bd.sort))
        throw new ErrorPreferenciasNoValidas("preferences.inbox.sort");
      bandeja.sort = bd.sort as PreferenciasBandeja["sort"];
    }
    if (bd.initial_tab !== undefined) {
      if (!(PESTANAS_INICIALES as readonly string[]).includes(bd.initial_tab))
        throw new ErrorPreferenciasNoValidas("preferences.inbox.initial_tab");
      bandeja.initial_tab = bd.initial_tab as PreferenciasBandeja["initial_tab"];
    }
    if (bd.remember_server !== undefined) {
      if (typeof bd.remember_server !== "boolean")
        throw new ErrorPreferenciasNoValidas("preferences.inbox.remember_server");
      bandeja.remember_server = bd.remember_server;
    }
    if (bd.favorite_server !== undefined) {
      if (bd.favorite_server !== null && !idServidorValido(bd.favorite_server))
        throw new ErrorPreferenciasNoValidas("preferences.inbox.favorite_server");
      bandeja.favorite_server = bd.favorite_server;
    }
  }
  let pausa = actuales.pause;
  const pz = cambios.pause;
  const zonaNueva = cambios.display?.time_zone;
  if (pz !== undefined) {
    if (pz.active !== undefined && typeof pz.active !== "boolean")
      throw new ErrorPreferenciasNoValidas("preferences.pause.active");
    const activa = pz.active ?? pausa.active;
    let hasta = pz.until !== undefined ? pz.until : pausa.until;
    if (hasta !== null && !fechaValida(hasta))
      throw new ErrorPreferenciasNoValidas("preferences.pause.until");
    // A date already in the past makes no sense when ACTIVATING or changing the date (today is fine: a one-day pause).
    const zona = zonaNueva && zonaHorariaValida(zonaNueva) ? zonaNueva : actuales.display.time_zone;
    if (activa && hasta !== null && pz.until !== undefined && hasta < hoyEnZona(new Date(), zona))
      throw new ErrorPreferenciasNoValidas("preferences.pause.until");
    if (!activa) hasta = null;
    pausa = { active: activa, until: hasta };
  }
  const d = cambios.display;
  let pantalla = actuales.display;
  if (d !== undefined) {
    pantalla = { ...pantalla };
    if (d.time_zone !== undefined) {
      if (!zonaHorariaValida(d.time_zone))
        throw new ErrorPreferenciasNoValidas("preferences.display.time_zone");
      pantalla.time_zone = d.time_zone;
    }
    if (d.time_format !== undefined) {
      if (!(FORMATOS_HORA as readonly string[]).includes(d.time_format))
        throw new ErrorPreferenciasNoValidas("preferences.display.time_format");
      pantalla.time_format = d.time_format as FormatoHora;
    }
  }
  const n = cambios.notices;
  if (n === undefined)
    return {
      ...actuales,
      display: pantalla,
      security: seguridad,
      pause: pausa,
      appearance: aspecto,
      accessibility: accesibilidad,
      inbox: bandeja,
      tokens,
    };
  const nuevos = { ...actuales.notices };
  if (n.muted_types !== undefined) {
    if (
      !Array.isArray(n.muted_types) ||
      n.muted_types.some((t) => !(TIPOS_AVISO as readonly string[]).includes(t))
    )
      throw new ErrorPreferenciasNoValidas("preferences.notices.muted_types");
    const pedidos = n.muted_types;
    nuevos.muted_types = TIPOS_AVISO.filter((t) => pedidos.includes(t));
  }
  if (n.token_alerts !== undefined) {
    const t = n.token_alerts;
    const raro =
      typeof t !== "object" ||
      t === null ||
      Object.keys(t).some((k) => k !== "instagram" && k !== "gateway") ||
      Object.values(t).some((v) => typeof v !== "boolean");
    if (raro) throw new ErrorPreferenciasNoValidas("preferences.notices.token_alerts");
    nuevos.token_alerts = { ...nuevos.token_alerts, ...t };
  }
  if (n.email_server_down !== undefined) {
    if (typeof n.email_server_down !== "boolean")
      throw new ErrorPreferenciasNoValidas("preferences.notices.email_server_down");
    nuevos.email_server_down = n.email_server_down;
  }
  if (n.email_server_down_servers !== undefined) {
    const l = n.email_server_down_servers;
    if (l !== null) {
      const mal =
        !Array.isArray(l) ||
        l.length === 0 ||
        l.length > MAX_SERVIDORES_AVISO_CAIDA ||
        l.some((x) => typeof x !== "string" || x.length < 1 || x.length > 200);
      if (mal)
        throw new ErrorPreferenciasNoValidas("preferences.notices.email_server_down_servers");
    }
    nuevos.email_server_down_servers = l === null ? null : [...new Set(l)];
  }
  if (n.publication_failed_email !== undefined) {
    if (!(MODOS_CORREO_FALLO as readonly string[]).includes(n.publication_failed_email))
      throw new ErrorPreferenciasNoValidas("preferences.notices.publication_failed_email");
    nuevos.publication_failed_email = n.publication_failed_email as ModoCorreoFallo;
  }
  return {
    ...actuales,
    notices: nuevos,
    display: pantalla,
    security: seguridad,
    pause: pausa,
    appearance: aspecto,
    accessibility: accesibilidad,
    inbox: bandeja,
    tokens,
  };
}

/** A person's preferences (with the default values where nothing is stored). */
export async function leerPreferencias(
  bd: Bd,
  idUsuario: string | null | undefined,
): Promise<PreferenciasApi> {
  if (!idUsuario) return PREFERENCIAS_POR_DEFECTO;
  const [f] = await bd
    .select({ p: ajustesUsuario.preferencias })
    .from(ajustesUsuario)
    .where(eq(ajustesUsuario.userId, idUsuario));
  return normalizarPreferencias(f?.p);
}

/**
 * Switches on the token-expiry notice by itself when the person saves a server or a token with "notify me"
 * (so they do not have to go to Preferences as well). It never switches anything off.
 */
export async function activarAlertaToken(
  bd: Bd,
  idUsuario: string,
  cual: keyof AlertasToken,
): Promise<void> {
  const actuales = await leerPreferencias(bd, idUsuario);
  if (actuales.notices.token_alerts[cual]) return;
  const nuevas: PreferenciasApi = {
    ...actuales,
    notices: {
      ...actuales.notices,
      token_alerts: { ...actuales.notices.token_alerts, [cual]: true },
    },
  };
  await bd
    .insert(ajustesUsuario)
    .values({ userId: idUsuario, preferencias: nuevas })
    .onConflictDoUpdate({ target: ajustesUsuario.userId, set: { preferencias: nuevas } });
}
