/**
 * NOTICE INBOX: the server-side logic.
 *
 * How it is thought of, in three ideas:
 *   1. A CONDITION is a fact worth knowing ("you have no 2FA", "the Instagram token expires in 9 days",
 *      "server X is not responding"). They are ALWAYS computed from the real state (database), never
 *      "remembered" separately: so they cannot go stale.
 *   2. SYNCHRONISING compares the current conditions with the notices already stored:
 *        - new condition            → the notice is created (only once: no duplicates);
 *        - condition that continues → what changed is updated (e.g. the days) and the rest is left as it is;
 *        - notice whose condition no longer holds → it is marked RESOLVED (it disappears by itself).
 *   3. The person only does two things: mark as SEEN (open the inbox) and DISMISS.
 *
 * The conditions are computed with a pure function (`condicionesDe`): same inputs, same conditions; so
 * it is easy to test and touches neither the network nor the database.
 */
import { contarSinAviso } from "../cuentas/inactividad";
import { leerPreferencias, type PreferenciasAvisos } from "../ajustes/preferencias";
import { and, desc, eq, isNull } from "drizzle-orm";
import { avisos, servidoresMcp, tokensGateway, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import type { Servidor } from "../http/contexto";
import { conEstadoAlDia } from "../mcp/salud";
import { clienteDelServicio, obtenerServicioMcp, SLUG_MULTIUSO } from "../mcp/servicioMcp";
import type { EstadoMcp } from "../mcp/clienteMultiuso";
import { clienteDeMultiuso } from "../mcp/servidorMultiuso";
import { diasRestantesToken } from "../mcp/tokenExterno";

export type SeveridadAviso = "info" | "warn" | "critical";

/** Stable types: the interface picks the text according to the type (and translates it); the server does not send sentences. */
export type TipoAviso =
  | "two_factor_missing"
  | "instagram_token_expiring"
  | "instagram_token_no_date"
  | "server_offline"
  | "jobs_failed"
  | "mcp_admin_token_old"
  | "mcp_admin_token_no_date"
  | "mcp_rotation_unfinished"
  | "inactivity_unnotified"
  | "gateway_token_expiring";

/** Rotation period of the MCP's administration token and when the delay turns critical. */
export const AVISO_MCP_TOKEN_DIAS = 30;
export const AVISO_MCP_TOKEN_CRITICO_DIAS = 45;

/** A token (Instagram or gateway) with 3 days or fewer becomes "critical". */
export const AVISO_TOKEN_CRITICO_DIAS = 3;
/** An already-expired gateway token keeps being warned about for this long (afterwards it adds nothing). */
export const DIAS_AVISO_TOKEN_CADUCADO = 30;

/** A condition detected right now. `datos` only carries what is needed to write the text (no secrets). */
export interface Condicion {
  clave: string;
  tipo: TipoAviso;
  severidad: SeveridadAviso;
  datos: Record<string, string | number>;
}

/** The minimum that must be known about each server to decide whether it generates notices. */
export interface ServidorParaAvisos {
  id: string;
  nombre: string;
  tipo: string;
  conectado: boolean;
  desactivadoPorTitular: boolean;
  ultimoEstado: string | null;
  /** Since when it has not responded (ISO), if known: it goes in the notice ("down since…, for…"). */
  caidoDesde?: string | null;
  tokenExternoEmitidoEn: string | null;
  /** Days the Instagram token is valid from issue (60 by default). */
  tokenVigenciaDias?: number;
  /** Lead time of the expiry notice (3, 7, 14 or 30); `null`/absent = no notice for this server. */
  tokenAvisoDias?: number | null;
  /** Multipurpose only: how many proposals failed (`null`/absent = it could not be queried: the notice is not invented). */
  propuestasFallidas?: number | null;
}

/**
 * What is known about the multipurpose MCP service (only for the OWNER, who administers it). `null` in `estado` =
 * "could not be queried now": in that case no notice that depends on it is invented.
 */
export interface ServicioParaAvisos {
  /** Date (YYYY-MM-DD) recorded in the panel when the master secret was set; `null` = not recorded. */
  rotadoEn: string | null;
  estado: EstadoMcp | null;
}

/** The minimum about a gateway token to decide whether it warns of its expiry. */
export interface TokenGatewayParaAvisos {
  id: string;
  nombre: string;
  revocado: boolean;
  /** Instant of expiry (ms); `null` = does not expire. */
  expiraEn: number | null;
  /** Lead time of the notice (3, 7, 14 or 30); `null` = no notice for this token. */
  avisoDias: number | null;
}

export interface EntradaCondiciones {
  dosFactores: boolean;
  servidores: ServidorParaAvisos[];
  /** Only if the person is the owner and the multipurpose service exists. */
  servicioMcp?: ServicioParaAvisos;
  /**
   * OWNER only: how many accounts have been inactive ≥ 11 months and could NOT be delivered the notice.
   * Their deletion is not scheduled; the owner decides (e.g. contacting them some other way).
   */
  inactivasSinAviso?: number;
  /** The person's notice preferences (muted ones and lead time); without them, the default values. */
  preferencias?: Pick<PreferenciasAvisos, "muted_types" | "token_alerts">;
  /** The person's gateway tokens (to warn about their expiry). */
  tokensGateway?: TokenGatewayParaAvisos[];
  ahora?: number;
}

/** Whole days elapsed since a YYYY-MM-DD date (0 if it is today or in the future). */
function diasDesde(fecha: string, ahora: number): number {
  return Math.max(0, Math.floor((ahora - Date.parse(`${fecha}T00:00:00Z`)) / 86_400_000));
}

/** Turns the account's real state into the list of active conditions. PURE function. */
export function condicionesDe(e: EntradaCondiciones): Condicion[] {
  const lista: Condicion[] = [];

  // 1. Two-step verification not enabled (a recommendation; it blocks nothing).
  if (!e.dosFactores) {
    lista.push({ clave: "dos_factores", tipo: "two_factor_missing", severidad: "warn", datos: {} });
  }

  // A server disconnected by the person or disabled by the owner gives no notices.
  const vivos = e.servidores.filter((s) => s.conectado && !s.desactivadoPorTitular);

  // 2. Instagram token (only if the person enabled this notice in Preferences; it is enabled by itself when saving a
  //    server with "notify me"). Each server brings ITS lead time: the one CLOSEST to expiring among those
  //    with a notice is the one warned about. The token's date is only asked for on queue servers (the owner's own) and the multipurpose one.
  const alertaInstagram = e.preferencias?.token_alerts.instagram === true;
  if (alertaInstagram) {
    const conToken = vivos.filter((s) => s.tipo === "approval-queue" || s.tipo === "multipurpose");
    const dias = conToken
      .filter((s) => s.tokenAvisoDias != null)
      .map((s) => ({
        d: diasRestantesToken(s.tokenExternoEmitidoEn, e.ahora, s.tokenVigenciaDias),
        antes: s.tokenAvisoDias as number,
      }))
      .filter((x): x is { d: number; antes: number } => x.d !== null && x.d <= x.antes)
      .map((x) => x.d);
    if (dias.length > 0) {
      const minimo = Math.min(...dias);
      lista.push({
        clave: "token_caducidad",
        tipo: "instagram_token_expiring",
        severidad: minimo <= AVISO_TOKEN_CRITICO_DIAS ? "critical" : "warn",
        datos: { days: minimo },
      });
    }
    // Without a recorded date the expiry cannot be warned about (the failure would be silent): that is what the notice says.
    if (
      conToken.some(
        (s) =>
          s.tipo === "approval-queue" &&
          diasRestantesToken(s.tokenExternoEmitidoEn, e.ahora, s.tokenVigenciaDias) === null,
      )
    ) {
      lista.push({
        clave: "token_sin_fecha",
        tipo: "instagram_token_no_date",
        severidad: "warn",
        datos: {},
      });
    }
  }

  // 2b. Gateway tokens (Claude Code's…): only if they enabled this notice and the token has "notify me".
  if (e.preferencias?.token_alerts.gateway === true) {
    const ahora = e.ahora ?? Date.now();
    for (const t of e.tokensGateway ?? []) {
      if (t.revocado || t.expiraEn === null || t.avisoDias === null) continue;
      const dias = Math.ceil((t.expiraEn - ahora) / 86_400_000);
      if (dias > t.avisoDias || dias < -DIAS_AVISO_TOKEN_CADUCADO) continue;
      const restantes = Math.max(0, dias);
      lista.push({
        clave: `gateway_token:${t.id}`,
        tipo: "gateway_token_expiring",
        severidad: restantes <= AVISO_TOKEN_CRITICO_DIAS ? "critical" : "warn",
        datos: { token_id: t.id, token_name: t.nombre, days: restantes },
      });
    }
  }

  // 3. A connected server that does not respond: one notice per server.
  for (const s of vivos) {
    if (s.ultimoEstado === "offline") {
      lista.push({
        clave: `servidor_offline:${s.id}`,
        tipo: "server_offline",
        severidad: "warn",
        datos: {
          server_id: s.id,
          server_name: s.nombre,
          ...(s.caidoDesde ? { since: s.caidoDesde } : {}),
        },
      });
    }
  }

  // 3b. FAILED proposals of a multipurpose server (a send that did not go out). One notice per server; it disappears
  //     by itself when none is left failed (it is reopened or cleaned up in the MCP).
  for (const s of vivos) {
    if (s.tipo === "multipurpose" && (s.propuestasFallidas ?? 0) > 0) {
      lista.push({
        clave: `propuestas_fallidas:${s.id}`,
        tipo: "jobs_failed",
        severidad: "warn",
        datos: { server_id: s.id, server_name: s.nombre, count: s.propuestasFallidas ?? 0 },
      });
    }
  }

  // 4. Administration token of the multipurpose MCP (owner only). Three different facts, three notices:
  //    - the date (the panel's or the one the MCP says it has) is not recorded → expiry cannot be warned about;
  //    - it is more than 30 days old → it is time to rotate it;
  //    - there is a half-done rotation (ADMIN_TOKEN_NEXT set and the panel already uses the new one) → it must be finished.
  const m = e.servicioMcp;
  if (m) {
    const ahora = e.ahora ?? Date.now();
    const sinFecha = m.rotadoEn === null || m.estado?.admin_token.rotated_at === null;
    if (sinFecha) {
      lista.push({
        clave: "mcp_token_sin_fecha",
        tipo: "mcp_admin_token_no_date",
        severidad: "warn",
        datos: {},
      });
    }
    if (m.rotadoEn !== null) {
      const dias = diasDesde(m.rotadoEn, ahora);
      if (dias > AVISO_MCP_TOKEN_DIAS) {
        lista.push({
          clave: "mcp_token_caducidad",
          tipo: "mcp_admin_token_old",
          severidad: dias > AVISO_MCP_TOKEN_CRITICO_DIAS ? "critical" : "warn",
          datos: { days: dias },
        });
      }
    }
    if (m.estado?.admin_token.next_stale) {
      lista.push({
        clave: "mcp_rotacion_a_medias",
        tipo: "mcp_rotation_unfinished",
        severidad: "warn",
        datos: {},
      });
    }
  }
  // 5. Inactive accounts that could not be warned (owner only): their deletion stays on hold until the owner decides.
  if ((e.inactivasSinAviso ?? 0) > 0) {
    lista.push({
      clave: "inactividad_sin_aviso",
      tipo: "inactivity_unnotified",
      severidad: "warn",
      datos: { count: e.inactivasSinAviso ?? 0 },
    });
  }
  // What the person muted does not appear… except what is CRITICAL: a token about to expire or a stopped service is always shown.
  const silenciados = new Set<string>(e.preferencias?.muted_types ?? []);
  return lista.filter((c) => c.severidad === "critical" || !silenciados.has(c.tipo));
}

/** How long the last `/status` response lasts before asking again (notices are recomputed often). */
const CACHE_ESTADO_MS = 5 * 60_000;
const cacheEstado = new Map<string, { hasta: number; estado: EstadoMcp | null }>();
/** For tests only: forgets what was queried. */
export function olvidarEstadoMcp(): void {
  cacheEstado.clear();
}

/** Queries `/status` with a timeout and a short cache. A failure is NOT a notice here (the "offline" notice already deals with that). */
async function estadoDelServicio(
  srv: Servidor,
  fila: NonNullable<Awaited<ReturnType<typeof obtenerServicioMcp>>>,
): Promise<EstadoMcp | null> {
  const ahora = Date.now();
  const previo = cacheEstado.get(fila.id);
  if (previo && previo.hasta > ahora) return previo.estado;
  let estado: EstadoMcp | null = null;
  try {
    const peticionar = srv.fetchMcp ?? fetch;
    const conLimite: typeof fetch = (url, init) =>
      peticionar(url, { ...init, signal: AbortSignal.timeout(3000) });
    estado = await clienteDelServicio(srv.boveda, fila, conLimite).estado();
  } catch {
    estado = null;
  }
  cacheEstado.set(fila.id, { hasta: ahora + CACHE_ESTADO_MS, estado });
  return estado;
}

/** How many failed proposals a multipurpose server has (`null` = could not be queried). */
async function contarFallidas(
  srv: Servidor,
  fila: typeof servidoresMcp.$inferSelect,
): Promise<number | null> {
  try {
    const { cliente, perfil } = await clienteDeMultiuso(srv, fila);
    const r = await Promise.race([
      cliente.trabajos(perfil, { estado: "failed", limite: 100 }, "es"),
      new Promise<never>((_, no) => setTimeout(() => no(new Error("tiempo")), 3000)),
    ]);
    return r.jobs.length;
  } catch {
    return null;
  }
}

/** Reads the person's real state and computes their conditions (refreshes the health of live servers). */
export async function leerCondiciones(srv: Servidor, idUsuario: string): Promise<Condicion[]> {
  const [persona] = await srv.bd
    .select({ dosFactores: user.twoFactorEnabled, rol: user.rol })
    .from(user)
    .where(eq(user.id, idUsuario));
  const filas = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, idUsuario));
  // Same as `GET /sections`: only the state of the live ones is updated.
  const alDia = await Promise.all(
    filas.map((f) => (f.conectado && !f.desactivadoPorTitular ? conEstadoAlDia(srv, f) : f)),
  );
  // Failed proposals of each live multipurpose server (with a timeout; if it does not answer, the notice is not invented).
  const fallidas = await Promise.all(
    alDia.map((f) =>
      f.tipo === "multipurpose" && f.conectado && !f.desactivadoPorTitular
        ? contarFallidas(srv, f)
        : Promise.resolve(null),
    ),
  );
  // The multipurpose service is only administered by the owner: other people are not told about it.
  const servicio =
    persona?.rol === "owner" ? await obtenerServicioMcp(srv.bd, SLUG_MULTIUSO) : null;
  const servicioMcp = servicio
    ? { rotadoEn: servicio.rotadoEn, estado: await estadoDelServicio(srv, servicio) }
    : undefined;
  const inactivasSinAviso = persona?.rol === "owner" ? await contarSinAviso(srv.bd, new Date()) : 0;
  const preferencias = (await leerPreferencias(srv.bd, idUsuario)).notices;
  const tokens = await srv.bd
    .select()
    .from(tokensGateway)
    .where(eq(tokensGateway.propietario, idUsuario));
  return condicionesDe({
    preferencias,
    tokensGateway: tokens.map((t) => ({
      id: t.id,
      nombre: t.nombre,
      revocado: t.revocadoEn !== null,
      expiraEn: t.expiraEn ? t.expiraEn.getTime() : null,
      avisoDias: t.avisoDias,
    })),
    dosFactores: persona?.dosFactores ?? false,
    inactivasSinAviso,
    ...(servicioMcp ? { servicioMcp } : {}),
    servidores: alDia.map((f, i) => ({
      propuestasFallidas: fallidas[i] ?? null,
      id: f.id,
      nombre: f.nombre,
      tipo: f.tipo,
      conectado: f.conectado,
      desactivadoPorTitular: f.desactivadoPorTitular,
      ultimoEstado: f.ultimoEstado,
      caidoDesde: f.caidoDesde?.toISOString() ?? null,
      tokenExternoEmitidoEn: f.tokenExternoEmitidoEn,
      tokenVigenciaDias: f.tokenExternoVigenciaDias,
      tokenAvisoDias: f.tokenExternoAvisoDias,
    })),
  });
}

export type FilaAviso = typeof avisos.$inferSelect;

/** What changed when synchronising: used to warn in real time (SSE) only about what really changed. */
export interface CambiosAvisos {
  creados: FilaAviso[];
  actualizados: FilaAviso[];
  resueltos: FilaAviso[];
}

const ORDEN_SEVERIDAD: Record<string, number> = { critical: 0, warn: 1, info: 2 };
const mismosDatos = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Brings the stored notices up to date with the current conditions (see the explanation above). It runs in a
 * transaction so two simultaneous requests do not duplicate anything; the table's partial unique index is the safety
 * net in case they still cross.
 */
export async function sincronizar(
  bd: Bd,
  idUsuario: string,
  condiciones: Condicion[],
  ahora = new Date(),
): Promise<CambiosAvisos> {
  return bd.transaction(async (tx) => {
    const activos = await tx
      .select()
      .from(avisos)
      .where(and(eq(avisos.propietario, idUsuario), isNull(avisos.resueltoEn)));
    const porClave = new Map(activos.map((a) => [a.clave, a]));
    const cambios: CambiosAvisos = { creados: [], actualizados: [], resueltos: [] };

    for (const c of condiciones) {
      const existente = porClave.get(c.clave);
      if (!existente) {
        const [nuevo] = await tx
          .insert(avisos)
          .values({
            propietario: idUsuario,
            clave: c.clave,
            tipo: c.tipo,
            severidad: c.severidad,
            datos: c.datos,
          })
          .returning();
        if (nuevo) cambios.creados.push(nuevo);
        continue;
      }
      const cambioSeveridad = existente.severidad !== c.severidad;
      if (cambioSeveridad || !mismosDatos(existente.datos, c.datos)) {
        // If it gets worse (from "warn" to "critical") it counts as unseen again: it deserves to be noticed again.
        const empeora =
          (ORDEN_SEVERIDAD[c.severidad] ?? 9) < (ORDEN_SEVERIDAD[existente.severidad] ?? 9);
        const [act] = await tx
          .update(avisos)
          .set({
            severidad: c.severidad,
            datos: c.datos,
            ...(empeora ? { vistoEn: null } : {}),
          })
          .where(eq(avisos.id, existente.id))
          .returning();
        if (act) cambios.actualizados.push(act);
      }
    }

    // What no longer holds is marked as resolved (it stays as history, it is not deleted).
    const vigentes = new Set(condiciones.map((c) => c.clave));
    for (const a of activos) {
      if (vigentes.has(a.clave)) continue;
      const [res] = await tx
        .update(avisos)
        .set({ resueltoEn: ahora })
        .where(eq(avisos.id, a.id))
        .returning();
      if (res) cambios.resueltos.push(res);
    }
    return cambios;
  });
}

/** The notices shown: active and not dismissed, most severe first and, on a tie, most recent. */
export async function listarVisibles(bd: Bd, idUsuario: string): Promise<FilaAviso[]> {
  const filas = await bd
    .select()
    .from(avisos)
    .where(
      and(
        eq(avisos.propietario, idUsuario),
        isNull(avisos.resueltoEn),
        isNull(avisos.descartadoEn),
      ),
    )
    .orderBy(desc(avisos.creadoEn));
  return filas.sort(
    (a, b) => (ORDEN_SEVERIDAD[a.severidad] ?? 9) - (ORDEN_SEVERIDAD[b.severidad] ?? 9),
  );
}

/** Opening the inbox: marks as seen all the visible notices that were not yet. Returns how many. */
export async function marcarVistos(bd: Bd, idUsuario: string, ahora = new Date()): Promise<number> {
  const r = await bd
    .update(avisos)
    .set({ vistoEn: ahora })
    .where(
      and(
        eq(avisos.propietario, idUsuario),
        isNull(avisos.resueltoEn),
        isNull(avisos.descartadoEn),
        isNull(avisos.vistoEn),
      ),
    )
    .returning({ id: avisos.id });
  return r.length;
}

/** Dismiss a person's notice. Returns `false` if it does not exist, is not theirs or is no longer active. */
export async function descartar(
  bd: Bd,
  idUsuario: string,
  id: string,
  ahora = new Date(),
): Promise<boolean> {
  const r = await bd
    .update(avisos)
    .set({ descartadoEn: ahora, vistoEn: ahora })
    .where(and(eq(avisos.id, id), eq(avisos.propietario, idUsuario), isNull(avisos.resueltoEn)))
    .returning({ id: avisos.id });
  return r.length > 0;
}

/** How a notice looks from the browser (without `propietario` nor internal fields). */
export function aRegistroAviso(f: FilaAviso) {
  return {
    id: f.id,
    key: f.clave,
    type: f.tipo,
    severity: f.severidad,
    data: f.datos,
    created_at: f.creadoEn.toISOString(),
    seen: f.vistoEn !== null,
  };
}
