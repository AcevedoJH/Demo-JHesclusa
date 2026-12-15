/**
 * BUZÓN DE AVISOS (BE-9, ADR-032) — lógica de la interfaz, sin pantalla.
 *
 * Idea en una frase: en vez de franjas amarillas que ocupan la pantalla de trabajo, hay una CAMPANA arriba a la
 * derecha. Cada «cosa que conviene saber» es un AVISO y la campana cuenta los que no has visto.
 *
 * Dónde se decide qué avisos hay:
 *   - En producción lo decide el SERVIDOR (tabla `avisos`, `GET /notices`, eventos `notice.*`): así es fiable entre
 *     dispositivos y funciona aunque no tengas el panel abierto. Aquí solo se PRESENTAN.
 *   - En la demo (datos de ejemplo) `derivarAvisos` calcula los mismos avisos con los datos simulados, con la misma
 *     regla que el servidor (`servidor/avisos/servicio.ts`: una condición = un aviso, sin duplicados).
 *
 * `presentar` convierte un aviso (tipo + datos) en lo que se pinta: el texto del diccionario (traducible), sus
 * variables y el botón de acción. Así el servidor nunca manda frases y el idioma lo decide la interfaz.
 */
import type { ClaveTexto } from "@/i18n/es";
import type { AvisoBuzon, AvisosBandeja, SeccionServidores, TipoAviso } from "@/datos/tipos";

/** Cómo se pinta un aviso. */
export interface PresentacionAviso {
  texto: ClaveTexto;
  variables?: Record<string, string | number>;
  /** Botón de acción («Activar ahora», «Ver servidor»): a dónde lleva y con qué texto. */
  accion?: { ruta: string; texto: ClaveTexto };
}

/** Convierte un aviso en lo que se pinta (texto, variables y acción). */
export function presentar(
  a: Pick<AvisoBuzon, "tipo" | "datos">,
  /** Para «servidor caído»: la hora de la caída y el tiempo que lleva, ya escritos en el idioma de la persona. */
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
        accion: { ruta: `/servers/${String(a.datos["server_id"] ?? "")}`, texto: "avServerOpen" },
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
 * Orden del buzón. Un servidor caído es una emergencia: SIEMPRE arriba, y entre varios caídos el que cayó
 * más tarde (el último en llegar) va el primero. Después, lo más grave primero; a igualdad, se conserva el orden.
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

/** Minutos que lleva caído un servidor, a partir de la hora de la caída (`null` si no se sabe). */
export function minutosCaido(a: Pick<AvisoBuzon, "datos">, ahora: number): number | null {
  const t = Date.parse(String(a.datos["since"] ?? ""));
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((ahora - t) / 60_000));
}

/** Días antes de la caducidad del token de Instagram a partir de los cuales se avisa (y cuándo es crítico). */
export const AVISO_TOKEN_DIAS = 14;
export const AVISO_TOKEN_CRITICO_DIAS = 3;

/** Una condición detectada ahora mismo (sin id ni «visto»: eso lo pone quien guarda los avisos). */
export type CondicionAviso = Pick<AvisoBuzon, "clave" | "tipo" | "severidad" | "datos">;

/** Lo que hace falta saber para deducir los avisos de la DEMO. `null` = «todavía no lo sé» (no se avisa). */
export interface EntradaAvisos {
  dosFactores: boolean | null;
  bandeja: AvisosBandeja | null;
  secciones: SeccionServidores[] | null;
}

/** Convierte lo que sabemos en la lista de condiciones activas. Función pura. */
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
