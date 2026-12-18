/**
 * The person's settings (`GET/PUT /api/v1/me/settings`): trash period and which actions
 * ask for a second confirmation. Response shape = the one the frontend validates (`EsquemaAjustes`).
 */
import { eq } from "drizzle-orm";
import { ajustesUsuario } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import {
  aplicarCambios,
  ErrorPreferenciasNoValidas,
  normalizarPreferencias,
  type CambiosPreferenciasApi,
  type PreferenciasApi,
} from "./preferencias";

/** Trash periods approved by the owner. There is no "never" (GDPR art. 5.1.e). */
export const DIAS_PAPELERA_PERMITIDOS = [7, 14, 30, 60, 90] as const;
export const DIAS_PAPELERA_POR_DEFECTO = 30;

/** Actions whose confirmation can be switched off. Irreversible ones are NOT here: they always ask for confirmation. */
const CONFIRMACIONES = ["revoke_token", "revoke_invitation", "trash", "disconnect_server"] as const;
type ClaveConfirmacion = (typeof CONFIRMACIONES)[number];
/** Name in the API → key stored in the database. */
const CLAVE_BD: Record<ClaveConfirmacion, string> = {
  revoke_token: "revocarToken",
  revoke_invitation: "revocarInvitacion",
  trash: "enviarAPapelera",
  disconnect_server: "desconectarServidor",
};

export interface AjustesApi {
  trash_retention_days: number;
  confirmations: Record<ClaveConfirmacion, boolean>;
  /** Language of the emails; `null` = not chosen. */
  notification_language: "es" | "en" | null;
  /** Preferences by topic (notices…), see `preferencias.ts`. */
  preferences: PreferenciasApi;
}

/** What is accepted when saving: only what changes. */
export interface CambiosAjustesApi {
  trash_retention_days?: number;
  confirmations?: Partial<Record<ClaveConfirmacion, boolean>>;
  notification_language?: "es" | "en" | null;
  preferences?: CambiosPreferenciasApi;
}

/** Validation error: the route turns it into `422 validation_failed`. */
export class ErrorAjustesNoValidos extends Error {
  constructor(public readonly campo: string) {
    super(`Ajuste no válido: ${campo}`);
    this.name = "ErrorAjustesNoValidos";
  }
}

async function leer(bd: Bd, idUsuario: string): Promise<AjustesApi> {
  const [fila] = await bd.select().from(ajustesUsuario).where(eq(ajustesUsuario.userId, idUsuario));
  const guardadas = fila?.confirmaciones ?? {};
  const idioma = fila?.idiomaNotificaciones;
  return {
    notification_language: idioma === "es" || idioma === "en" ? idioma : null,
    preferences: normalizarPreferencias(fila?.preferencias),
    trash_retention_days: fila?.diasPapelera ?? DIAS_PAPELERA_POR_DEFECTO,
    // Whatever is not stored means "ask for confirmation" (the safe side).
    confirmations: {
      revoke_token: guardadas[CLAVE_BD.revoke_token] ?? true,
      revoke_invitation: guardadas[CLAVE_BD.revoke_invitation] ?? true,
      trash: guardadas[CLAVE_BD.trash] ?? true,
      disconnect_server: guardadas[CLAVE_BD.disconnect_server] ?? true,
    },
  };
}

export function obtenerAjustes(bd: Bd, idUsuario: string): Promise<AjustesApi> {
  return leer(bd, idUsuario);
}

export async function guardarAjustes(
  bd: Bd,
  idUsuario: string,
  cambios: CambiosAjustesApi,
): Promise<AjustesApi> {
  const dias = cambios.trash_retention_days;
  if (dias !== undefined && !(DIAS_PAPELERA_PERMITIDOS as readonly number[]).includes(dias)) {
    throw new ErrorAjustesNoValidos("trash_retention_days");
  }
  const lang = cambios.notification_language;
  if (lang !== undefined && lang !== null && lang !== "es" && lang !== "en")
    throw new ErrorAjustesNoValidos("notification_language");
  const confirmaciones = cambios.confirmations ?? {};
  for (const [clave, valor] of Object.entries(confirmaciones)) {
    // An unknown key (e.g. an irreversible action) or a value that is not true/false is rejected.
    if (!(CONFIRMACIONES as readonly string[]).includes(clave) || typeof valor !== "boolean") {
      throw new ErrorAjustesNoValidos(`confirmations.${clave}`);
    }
  }

  let preferencias: PreferenciasApi;
  const actuales = await leer(bd, idUsuario);
  try {
    preferencias = aplicarCambios(actuales.preferences, cambios.preferences ?? {});
  } catch (e) {
    if (e instanceof ErrorPreferenciasNoValidas) throw new ErrorAjustesNoValidos(e.campo);
    throw e;
  }
  const nuevas = { ...actuales.confirmations, ...confirmaciones };
  const idiomaNuevo = lang === undefined ? actuales.notification_language : lang;
  await bd
    .insert(ajustesUsuario)
    .values({
      userId: idUsuario,
      diasPapelera: dias ?? actuales.trash_retention_days,
      idiomaNotificaciones: idiomaNuevo,
      preferencias,
      confirmaciones: Object.fromEntries(CONFIRMACIONES.map((c) => [CLAVE_BD[c], nuevas[c]])),
    })
    .onConflictDoUpdate({
      target: ajustesUsuario.userId,
      set: {
        diasPapelera: dias ?? actuales.trash_retention_days,
        idiomaNotificaciones: idiomaNuevo,
        preferencias,
        confirmaciones: Object.fromEntries(CONFIRMACIONES.map((c) => [CLAVE_BD[c], nuevas[c]])),
      },
    });
  return leer(bd, idUsuario);
}
