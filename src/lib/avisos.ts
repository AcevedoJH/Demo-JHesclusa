/**
 * NOTICE INBOX: interface logic, without a screen.
 *
 * Idea in one sentence: instead of yellow strips taking up the work screen, there is a BELL at the top
 * right. Each "thing worth knowing" is a NOTICE and the bell counts those you have not seen.
 *
 * Where it is decided which notices exist:
 *   - In production the SERVER decides (`avisos` table, `GET /notices`, `notice.*` events): this way it is reliable across
 *     devices and works even if you do not have the panel open. Here they are only PRESENTED.
 *   - In the demo (sample data) `derivarAvisos` computes the same notices with the simulated data, with the same
 *     rule as the server (`servidor/avisos/servicio.ts`: one condition = one notice, no duplicates).
 *
 * `presentar` turns a notice (type + data) into what is painted: the dictionary text (translatable), its
 * variables and the action button. This way the server never sends sentences and the interface decides the language.
 */
import { rutaServidor } from "@/lib/rutaServidor";
import type { ClaveTexto } from "@/i18n/es";
import type { AvisoBuzon, AvisosBandeja, SeccionServidores, TipoAviso } from "@/datos/tipos";

/** How a notice is painted. */
export interface PresentacionAviso {
  texto: ClaveTexto;
  variables?: Record<string, string | number>;
  /** Action button ("Activate now", "View server"): where it leads and with what text. */
  accion?: { ruta: string; texto: ClaveTexto };
}

/** Turns a notice into what is painted (text, variables and action). */
export function presentar(
  a: Pick<AvisoBuzon, "tipo" | "datos">,
  /** For "server down": the time of the outage and how long it has lasted, already written in the person's language. */
  caida?: { desde: string; tiempo: string },
): PresentacionAviso {
  switch (a.tipo) {
    case "two_factor_missing":
      return { texto: "rec2fa", accion: { ruta: "/settings/account", texto: "rec2faLink" } };
    case "instagram_token_no_date":
      return { texto: "tokenNoDate" };
    case "instagram_token_expiring":
      return {
        texto: Number(a.datos["days"]) === 0 ? "tokenExpired" : "tokenAlertN",
        variables: { n: Number(a.datos["days"] ?? 0) },
      };
    case "gateway_token_expiring":
      return {
        texto: Number(a.datos["days"]) === 0 ? "gwTokenExpired" : "gwTokenAlertN",
        variables: {
          nombre: String(a.datos["token_name"] ?? ""),
          n: Number(a.datos["days"] ?? 0),
        },
        accion: { ruta: "/settings/tokens", texto: "gwTokenOpen" },
      };
    case "server_offline":
      return {
        texto: caida ? "avServerOfflineDesde" : "avServerOffline",
        variables: {
          nombre: String(a.datos["server_name"] ?? ""),
          desde: caida?.desde ?? "",
          tiempo: caida?.tiempo ?? "",
        },
        accion: { ruta: rutaServidor(String(a.datos["server_id"] ?? "")), texto: "avServerOpen" },
      };
    case "jobs_failed":
      return {
        texto: "avJobsFailed",
        variables: {
          nombre: String(a.datos["server_name"] ?? ""),
          n: Number(a.datos["count"] ?? 0),
        },
        accion: { ruta: "/inbox", texto: "avJobsFailedOpen" },
      };
    case "mcp_admin_token_old":
      return { texto: "avMcpTokenOld", variables: { n: Number(a.datos["days"] ?? 0) } };
    case "mcp_admin_token_no_date":
      return { texto: "avMcpTokenNoDate" };
    case "mcp_rotation_unfinished":
      return { texto: "avMcpRotation" };
    case "inactivity_unnotified":
      return {
        texto: "avInactivityUnnotified",
        variables: { n: Number(a.datos["count"] ?? 0) },
        accion: { ruta: "/admin/users", texto: "avInactivityOpen" },
      };
  }
}

/**
 * Inbox order. A server down is an emergency: ALWAYS on top, and among several down the one that fell
 * latest (the last to arrive) goes first. Then, the most serious first; on a tie, the order is kept.
 */
const GRAVEDAD = { critical: 0, warn: 1, info: 2 } as const;
export function ordenarAvisos(lista: readonly AvisoBuzon[]): AvisoBuzon[] {
  const desde = (a: AvisoBuzon) => {
    const t = Date.parse(String(a.datos["since"] ?? ""));
    return Number.isNaN(t) ? 0 : t;
  };
  const rango = (a: AvisoBuzon) => (a.tipo === "server_offline" ? -1 : GRAVEDAD[a.severidad]);
  return lista
    .map((a, i) => ({ a, i }))
    .sort((x, y) => {
      const r = rango(x.a) - rango(y.a);
      if (r !== 0) return r;
      if (x.a.tipo === "server_offline" && y.a.tipo === "server_offline") {
        const d = desde(y.a) - desde(x.a);
        if (d !== 0) return d;
      }
      return x.i - y.i;
    })
    .map((x) => x.a);
}

/** Minutes a server has been down, from the time of the outage (`null` if unknown). */
export function minutosCaido(a: Pick<AvisoBuzon, "datos">, ahora: number): number | null {
  const t = Date.parse(String(a.datos["since"] ?? ""));
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((ahora - t) / 60_000));
}

/** Days before the Instagram token expires from which a notice is raised (and when it is critical). */
export const AVISO_TOKEN_DIAS = 14;
export const AVISO_TOKEN_CRITICO_DIAS = 3;

/** A condition detected right now (without id or "seen": whoever stores the notices adds that). */
export type CondicionAviso = Pick<AvisoBuzon, "clave" | "tipo" | "severidad" | "datos">;

/** What is needed to deduce the DEMO's notices. `null` = "I do not know yet" (no notice). */
export interface EntradaAvisos {
  dosFactores: boolean | null;
  bandeja: AvisosBandeja | null;
  secciones: SeccionServidores[] | null;
}

/** Turns what we know into the list of active conditions. Pure function. */
export function derivarAvisos(e: EntradaAvisos): CondicionAviso[] {
  const lista: CondicionAviso[] = [];
  const nueva = (
    clave: string,
    tipo: TipoAviso,
    severidad: AvisoBuzon["severidad"],
    datos: AvisoBuzon["datos"] = {},
  ) => lista.push({ clave, tipo, severidad, datos });

  if (e.dosFactores === false) nueva("dos_factores", "two_factor_missing", "warn");
  if (e.bandeja?.tokenSinFecha) nueva("token_sin_fecha", "instagram_token_no_date", "warn");
  const dias = e.bandeja?.tokenCaducaEnDias;
  if (dias != null && dias <= AVISO_TOKEN_DIAS) {
    nueva(
      "token_caducidad",
      "instagram_token_expiring",
      dias <= AVISO_TOKEN_CRITICO_DIAS ? "critical" : "warn",
      { days: dias },
    );
  }
  for (const seccion of e.secciones ?? []) {
    for (const s of seccion.servidores) {
      if (s.estado === "offline") {
        nueva(`servidor_offline:${s.id}`, "server_offline", "warn", {
          server_id: s.id,
          server_name: s.nombre,
          ...(s.caidoDesde ? { since: s.caidoDesde } : {}),
        });
      }
    }
  }
  return lista;
}
