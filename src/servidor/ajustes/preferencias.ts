/**
 * Preferencias NUEVAS de la persona (2026-12-14), guardadas todas juntas en la columna `preferencias` (jsonb) de
 * `ajustes_usuario`. Se organizan por temas («notices» = avisos…) para que cada mejora de Ajustes añada su rincón
 * sin una migración nueva. Aquí vive TODA la validación: lo que llegue de fuera se comprueba campo a campo y lo que
 * falte se rellena con el valor por defecto (el lado seguro: seguir avisando).
 *
 *   notices.muted_types         tipos de aviso del buzón que la persona no quiere ver
 *   notices.token_alerts        ¿avisos de caducidad de tokens? `instagram` (token del servidor) y `gateway` (tokens de
 *                               conexión). Por defecto APAGADOS; se encienden solos al guardar un servidor o un token con
 *                               «avísame». Con cuánta antelación avisa lo decide cada servidor/token (3, 7, 14 o 30 días).
 *   notices.email_server_down   ¿correo cuando un servidor suyo lleva ≥ 60 min caído? (por defecto sí)
 *   notices.email_server_down_servers  de CUÁLES: `null` = todos sus servidores (defecto, también los que añada después) o una
 *                               lista de ids de servidor (solo esos; hasta 100). Una lista nunca va vacía (para no avisar de
 *                               nada se apaga el interruptor).
 *   notices.publication_failed_email  correo cuando una publicación/envío FALLA: `instant` (defecto) u `off`. Sin resumen diario
 *                               (decisión del titular 2026-12-15: ahorra cuota de correo; todo se ve en el panel)
 *   security.idle_timeout_minutes  cierra la sesión tras tantos minutos sin actividad (15, 60, 480) o `null` = nunca (defecto)
 *   security.password_change_sessions  qué hacer con las sesiones al cambiar la contraseña, para PRE-ELEGIR en el aviso: `all`
 *                               (defecto: cierra todas, también esta), `others` (cierra las demás y sigue aquí) o `none`
 *                               (mantiene todas). Solo es la opción que sale marcada: la persona la confirma al cambiarla.
 *   security.new_device_alert   ¿correo «nuevo acceso» al entrar desde un navegador que no conocemos? (por defecto sí; la
 *                               entrada se anota igualmente en la auditoría y se ve en «Actividad de mi cuenta»)
 *   pause.active / pause.until  pausa general («modo vacaciones»): mientras esté activa no se aprueba nada nuevo y los
 *                               servidores multiuso quedan pausados en el MCP. `until` = último día de pausa (AAAA-MM-DD, en
 *                               su zona horaria) o `null` = hasta que la quite a mano. Pasado ese día se acaba sola.
 *   appearance.theme / language  tema (`light`, `dark`, `system`) e idioma (`es`, `en`) elegidos; `null` = nada guardado
 *                               (se usa lo del dispositivo). Así el aspecto elegido sigue a la persona a cualquier dispositivo.
 *   accessibility.*             reduce_motion (sin animaciones), high_contrast (contraste alto), text_size (`normal`, `large`,
 *                               `xlarge`) y density (`comfortable`, `compact`). Siguen a la persona a cualquier dispositivo.
 *   inbox.sort / initial_tab / remember_server  bandeja de aprobación: orden de la lista (`auto`, `publish_asc`,
 *                               `publish_desc`, `created_desc`, `created_asc`), pestaña con la que se abre (`pending_approval`
 *                               por defecto) y si se recuerda el último servidor elegido en cada sección (por defecto sí).
 *   inbox.favorite_server       servidor favorito (id) con el que se abren siempre las secciones donde está conectado; `null` = ninguno.
 *                               Solo es una preferencia: si el servidor ya no existe o no está en esa sección, se ignora sin error.
 *   tokens.gateway_expiry_days / gateway_warn_days / instagram_valid_days  valores por DEFECTO al crear un token de gateway
 *                               (caduca en N días o `null` = no caduca; defecto 90; avisar con 3, 7, 14 o 30 días o `null` = sin aviso)
 *                               y al dar de alta un token de Instagram («válido por» N días; defecto 60). Solo rellenan el formulario.
 *   display.time_zone           zona horaria IANA con la que ve las fechas y con la que se decide qué día es «hoy»
 *                               para ella (fin de la pausa general; defecto Europe/Madrid)
 *   display.time_format         formato de hora: `auto` (según el idioma), `24h` o `12h`
 */
import { eq } from "drizzle-orm";
import { ajustesUsuario } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

/** Un id de servidor tiene esta forma (UUID u otro identificador corto): solo letras, números y guiones. */
function idServidorValido(v: unknown): v is string {
  return typeof v === "string" && v.length >= 1 && v.length <= 64 && /^[A-Za-z0-9_-]+$/.test(v);
}

/** Tipos de aviso del buzón que se pueden silenciar (los mismos que genera `avisos/servicio.ts`). */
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

/** Antelación posible de un aviso de caducidad (la elige cada servidor o token al guardarlo). */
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

/** ¿Hay que escribirle a esta persona si ESTE servidor lleva caído más de una hora? */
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

/** Minutos de inactividad tras los que se cierra la sesión (la persona elige; `null` = nunca). */
export const MINUTOS_INACTIVIDAD = [15, 30, 60, 480, 720, 1440] as const;
export const MODOS_SESIONES_CLAVE = ["all", "others", "none"] as const;
export type ModoSesionesClave = (typeof MODOS_SESIONES_CLAVE)[number];

export type PreferenciasSeguridad = {
  /** Qué sale marcado al cambiar la contraseña: cerrar todas (defecto), cerrar las demás o mantenerlas. */
  password_change_sessions: ModoSesionesClave;
  idle_timeout_minutes: number | null;
  /** ¿Correo cuando se entra desde un dispositivo nuevo? (por defecto sí) */
  new_device_alert: boolean;
};

/** Pausa general: `until` es el ÚLTIMO día de pausa (inclusive) en la zona de la persona; `null` = sin fecha. */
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
  /** Servidor favorito (id) con el que se abren las secciones; `null` = ninguno. Un id que ya no existe se ignora. */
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

/** ¿Es una zona horaria IANA que este sistema conoce («Europe/Madrid», «UTC»…)? */
export function fechaValida(f: unknown): f is string {
  if (typeof f !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const d = new Date(`${f}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
}

/** El día de hoy (AAAA-MM-DD) en una zona horaria. */
export function hoyEnZona(instante: Date, zona: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instante);
}

/** ¿Está la pausa general en marcha ahora mismo? (activa y sin haber pasado el último día elegido). */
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

/** Hora (0–23) de un instante en una zona horaria. */
export function horaEnZona(instante: Date, zona: string): number {
  const h = new Intl.DateTimeFormat("en-GB", {
    timeZone: zona,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instante);
  return Number(h.find((p) => p.type === "hour")?.value ?? 0);
}

/** Lista de ids guardada (o `null` = todos): lo que no sea una lista válida y no vacía vale «todos». */
function listaDeServidores(v: unknown): string[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const ids = v.filter(
    (x): x is string => typeof x === "string" && x.length > 0 && x.length <= 200,
  );
  return ids.length === 0 ? null : [...new Set(ids)].slice(0, MAX_SERVIDORES_AVISO_CAIDA);
}

/** Lo que se acepta al guardar: solo lo que cambia, por temas. */
/** `muted_types` y `publication_failed_email` llegan como texto libre: `aplicarCambios` comprueba cada valor. */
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
  /** Llegan como texto libre: `aplicarCambios` comprueba cada valor. */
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

/** Error de validación: lleva el campo (la ruta lo convierte en `422 validation_failed`). */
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

/** Normaliza lo guardado (puede faltar o estar a medias): lo desconocido se ignora, lo que falta vale el defecto. */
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
  // Pasado el último día elegido, la pausa se acaba sola: así lo que se lee ya es lo que está vigente.
  const caducada = hasta !== null && hasta < hoyEnZona(new Date(), zona);
  return {
    tokens: {
      // `null` guardado = «no caduca»; si falta o es raro vale el defecto (90 días).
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

/** Valida los cambios recibidos y los aplica sobre las preferencias actuales. Lanza `ErrorPreferenciasNoValidas`. */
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
    // Una fecha ya pasada no tiene sentido al ACTIVAR o cambiar la fecha (hoy sí vale: pausa de un solo día).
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

/** Las preferencias de una persona (con los valores por defecto donde no haya nada guardado). */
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
 * Enciende solo el aviso de caducidad de tokens cuando la persona guarda un servidor o un token con «avísame»
 * (así no tiene que ir además a Preferencias). No apaga nunca nada.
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
