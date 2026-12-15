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
 *   notices.email_server_down   ¿correo cuando un servidor suyo lleva ≥ 30 min caído? (por defecto sí)
 *   notices.publication_failed_email  correo cuando una publicación/envío FALLA: `instant` (defecto) u `off`. Sin resumen diario
 *                               (decisión del titular 2026-12-15: ahorra cuota de correo; todo se ve en el panel)
 *   security.idle_timeout_minutes  cierra la sesión tras tantos minutos sin actividad (15, 60, 480) o `null` = nunca (defecto)
 *   pause.active / pause.until  pausa general («modo vacaciones»): mientras esté activa no se aprueba nada nuevo y los
 *                               servidores multiuso quedan pausados en el MCP. `until` = último día de pausa (AAAA-MM-DD, en
 *                               su zona horaria) o `null` = hasta que la quite a mano. Pasado ese día se acaba sola.
 *   appearance.theme / language  tema (`light`, `dark`, `system`) e idioma (`es`, `en`) elegidos; `null` = nada guardado
 *                               (se usa lo del dispositivo). Así el aspecto elegido sigue a la persona a cualquier dispositivo.
 *   display.time_zone           zona horaria IANA con la que ve las fechas y a la que se ajusta el resumen diario
 *                               (defecto Europe/Madrid)
 *   display.time_format         formato de hora: `auto` (según el idioma), `24h` o `12h`
 */
import { eq } from "drizzle-orm";
import { ajustesUsuario } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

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
  publication_failed_email: ModoCorreoFallo;
};

export const FORMATOS_HORA = ["auto", "24h", "12h"] as const;
export type FormatoHora = (typeof FORMATOS_HORA)[number];
export const ZONA_POR_DEFECTO = "Europe/Madrid";

export type PreferenciasPantalla = {
  time_zone: string;
  time_format: FormatoHora;
};

/** Minutos de inactividad tras los que se cierra la sesión (la persona elige; `null` = nunca). */
export const MINUTOS_INACTIVIDAD = [15, 30, 60, 480, 720, 1440] as const;
export type PreferenciasSeguridad = { idle_timeout_minutes: number | null };

/** Pausa general: `until` es el ÚLTIMO día de pausa (inclusive) en la zona de la persona; `null` = sin fecha. */
export type PreferenciasPausa = { active: boolean; until: string | null };

export const TEMAS = ["light", "dark", "system"] as const;
export const IDIOMAS = ["es", "en"] as const;
export type PreferenciasAspecto = {
  theme: (typeof TEMAS)[number] | null;
  language: (typeof IDIOMAS)[number] | null;
};

export type PreferenciasApi = {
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

/** Lo que se acepta al guardar: solo lo que cambia, por temas. */
/** `muted_types` y `publication_failed_email` llegan como texto libre: `aplicarCambios` comprueba cada valor. */
export interface CambiosPreferenciasApi {
  notices?: Partial<
    Omit<PreferenciasAvisos, "muted_types" | "publication_failed_email" | "token_alerts">
  > & {
    muted_types?: string[];
    publication_failed_email?: string;
    token_alerts?: Partial<AlertasToken>;
  };
  /** Llegan como texto libre: `aplicarCambios` comprueba cada valor. */
  display?: { time_zone?: string; time_format?: string };
  security?: { idle_timeout_minutes?: number | null };
  pause?: { active?: boolean; until?: string | null };
  appearance?: { theme?: string | null; language?: string | null };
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
    publication_failed_email: "instant",
  },
  display: { time_zone: ZONA_POR_DEFECTO, time_format: "auto" },
  security: { idle_timeout_minutes: null },
  pause: { active: false, until: null },
  appearance: { theme: null, language: null },
};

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
  const pausaActiva = pz["active"] === true;
  const zona = zonaHorariaValida(pa["time_zone"]) ? pa["time_zone"] : ZONA_POR_DEFECTO;
  const hasta = pausaActiva && fechaValida(pz["until"]) ? pz["until"] : null;
  // Pasado el último día elegido, la pausa se acaba sola: así lo que se lee ya es lo que está vigente.
  const caducada = hasta !== null && hasta < hoyEnZona(new Date(), zona);
  return {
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
    seguridad = { idle_timeout_minutes: m };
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
