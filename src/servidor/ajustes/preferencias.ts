/**
 * Preferencias NUEVAS de la persona (2026-12-14), guardadas todas juntas en la columna `preferencias` (jsonb) de
 * `ajustes_usuario`. Se organizan por temas («notices» = avisos…) para que cada mejora de Ajustes añada su rincón
 * sin una migración nueva. Aquí vive TODA la validación: lo que llegue de fuera se comprueba campo a campo y lo que
 * falte se rellena con el valor por defecto (el lado seguro: seguir avisando).
 *
 *   notices.muted_types         tipos de aviso del buzón que la persona no quiere ver
 *   notices.token_warning_days  con cuántos días de antelación avisa que caduca el token de Instagram (30, 14 o 7)
 *   notices.email_server_down   ¿correo cuando un servidor suyo lleva ≥ 30 min caído? (por defecto sí)
 */
import { eq } from "drizzle-orm";
import { ajustesUsuario } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

/** Tipos de aviso del buzón que se pueden silenciar (los mismos que genera `avisos/servicio.ts`). */
export const TIPOS_AVISO = [
  "two_factor_missing",
  "instagram_token_expiring",
  "instagram_token_no_date",
  "server_offline",
  "jobs_failed",
  "mcp_admin_token_old",
  "mcp_admin_token_no_date",
  "mcp_rotation_unfinished",
  "inactivity_unnotified",
] as const;
export type TipoAvisoSilenciable = (typeof TIPOS_AVISO)[number];

export const DIAS_ANTELACION_TOKEN = [30, 14, 7] as const;
export const DIAS_ANTELACION_TOKEN_POR_DEFECTO = 14;

export type PreferenciasAvisos = {
  muted_types: TipoAvisoSilenciable[];
  token_warning_days: number;
  email_server_down: boolean;
};

export type PreferenciasApi = {
  notices: PreferenciasAvisos;
};

/** Lo que se acepta al guardar: solo lo que cambia, por temas. */
/** `muted_types` llega como texto libre: `aplicarCambios` comprueba que cada uno sea un tipo real. */
export interface CambiosPreferenciasApi {
  notices?: Partial<Omit<PreferenciasAvisos, "muted_types">> & { muted_types?: string[] };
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
    token_warning_days: DIAS_ANTELACION_TOKEN_POR_DEFECTO,
    email_server_down: true,
  },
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
  const dias = av["token_warning_days"];
  return {
    notices: {
      muted_types: [...silenciados],
      token_warning_days: (DIAS_ANTELACION_TOKEN as readonly unknown[]).includes(dias)
        ? (dias as number)
        : DIAS_ANTELACION_TOKEN_POR_DEFECTO,
      email_server_down:
        typeof av["email_server_down"] === "boolean" ? av["email_server_down"] : true,
    },
  };
}

/** Valida los cambios recibidos y los aplica sobre las preferencias actuales. Lanza `ErrorPreferenciasNoValidas`. */
export function aplicarCambios(
  actuales: PreferenciasApi,
  cambios: CambiosPreferenciasApi,
): PreferenciasApi {
  const n = cambios.notices;
  if (n === undefined) return actuales;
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
  if (n.token_warning_days !== undefined) {
    if (!(DIAS_ANTELACION_TOKEN as readonly number[]).includes(n.token_warning_days))
      throw new ErrorPreferenciasNoValidas("preferences.notices.token_warning_days");
    nuevos.token_warning_days = n.token_warning_days;
  }
  if (n.email_server_down !== undefined) {
    if (typeof n.email_server_down !== "boolean")
      throw new ErrorPreferenciasNoValidas("preferences.notices.email_server_down");
    nuevos.email_server_down = n.email_server_down;
  }
  return { ...actuales, notices: nuevos };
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
