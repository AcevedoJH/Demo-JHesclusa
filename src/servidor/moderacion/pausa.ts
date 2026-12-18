/**
 * Moderation pause of a person's multipurpose servers.
 *
 * Idea: the DESIRED state comes from the account. If the person is NOT active (suspended or blocked), all their profiles
 * in the multipurpose MCP must be PAUSED; if active, none. The column `servidores_mcp.pausado_en` stores what
 * the MCP CONFIRMED. The reconciler compares the two things and calls `pause`/`resume` only where they differ.
 *
 * Why this way and not "fire and forget":
 *  - The suspension holds EVEN IF the MCP does not answer: the gateway already rejects a suspended account's token. If the MCP
 *    is down, the measure applies anyway and the reconciler retries it at every periodic check.
 *  - It is idempotent: it can be called as many times as needed (after each measure and every few minutes) with no odd effects.
 *  - Nothing is deleted: pausing keeps configuration, queues and evidence. It only closes the door.
 */
import { registrarError } from "../registro";
import { and, eq, isNotNull } from "drizzle-orm";
import { ajustesUsuario, servidoresMcp, user } from "../bd/esquema";
import { leerPreferencias, normalizarPreferencias, pausaVigente } from "../ajustes/preferencias";
import { ErrorHttp } from "../http/errores";
import type { Servidor } from "../http/contexto";
import { clienteDelServicio, obtenerServicioMcpPorId } from "../mcp/servicioMcp";
import { TIPO_MULTIUSO } from "../mcp/servidorMultiuso";

type Deps = Pick<Servidor, "bd" | "boveda" | "fetchMcp">;
type Fila = typeof servidoresMcp.$inferSelect;

export interface ResultadoPausa {
  /** Profiles that ended up paused in this pass. */
  pausados: number;
  /** Profiles that were resumed in this pass. */
  reanudados: number;
  /** Profiles the MCP could not handle: they will be retried at the next check. */
  pendientes: number;
}

/** Brings ONE server into line with what is desired. Returns what it did. If the MCP does not answer it throws the error (the caller counts it). */
async function igualar(deps: Deps, f: Fila, pausar: boolean, ahora: Date) {
  if (!f.servicioId || !f.perfilMcp) return "nada" as const;
  if (pausar === (f.pausadoEn !== null)) return "nada" as const;
  const servicio = await obtenerServicioMcpPorId(deps.bd, f.servicioId);
  if (!servicio) throw new ErrorHttp(503, "service_unavailable");
  const cliente = clienteDelServicio(deps.boveda, servicio, deps.fetchMcp);
  try {
    if (pausar) await cliente.pausarPerfil(f.perfilMcp);
    else await cliente.reanudarPerfil(f.perfilMcp);
  } catch (e) {
    // 404: the profile no longer exists in the MCP; there is nothing to pause or resume.
    if (!(e instanceof ErrorHttp && e.status === 404)) throw e;
  }
  await deps.bd
    .update(servidoresMcp)
    .set({ pausadoEn: pausar ? ahora : null })
    .where(eq(servidoresMcp.id, f.id));
  return pausar ? ("pausado" as const) : ("reanudado" as const);
}

async function recorrer(deps: Deps, filas: { fila: Fila; pausar: boolean }[], ahora: Date) {
  const r: ResultadoPausa = { pausados: 0, reanudados: 0, pendientes: 0 };
  for (const { fila, pausar } of filas) {
    try {
      const hecho = await igualar(deps, fila, pausar, ahora);
      if (hecho === "pausado") r.pausados += 1;
      if (hecho === "reanudado") r.reanudados += 1;
    } catch {
      r.pendientes += 1;
      // No details: the error could carry internal addresses.
      registrarError({ mensaje: "pausa_perfil_pendiente" });
    }
  }
  return r;
}

/** Reconciles ONE person's multipurpose servers (after a measure). */
export async function conciliarPausaPersona(
  deps: Deps,
  idPersona: string,
  ahora: Date = new Date(),
): Promise<ResultadoPausa> {
  const [p] = await deps.bd
    .select({ estado: user.estado })
    .from(user)
    .where(eq(user.id, idPersona));
  if (!p) return { pausados: 0, reanudados: 0, pendientes: 0 };
  const filas = await deps.bd
    .select()
    .from(servidoresMcp)
    .where(and(eq(servidoresMcp.propietario, idPersona), eq(servidoresMcp.tipo, TIPO_MULTIUSO)));
  // Paused if the ACCOUNT is not active (moderation) or if the person switched on their general pause ("holiday mode").
  const vacaciones = pausaVigente(await leerPreferencias(deps.bd, idPersona), ahora);
  return recorrer(
    deps,
    filas.map((fila) => ({ fila, pausar: p.estado !== "active" || vacaciones })),
    ahora,
  );
}

/**
 * Reconciles ALL the people: retries what the MCP could not handle before. It only looks at what differs (profiles of
 * non-active accounts without a confirmed pause, and paused profiles of already-active accounts), so it is cheap.
 */
export async function conciliarPausaTodas(
  deps: Deps,
  ahora: Date = new Date(),
): Promise<ResultadoPausa> {
  const filas = await deps.bd
    .select({ fila: servidoresMcp, estado: user.estado, prefs: ajustesUsuario.preferencias })
    .from(servidoresMcp)
    .innerJoin(user, eq(user.id, servidoresMcp.propietario))
    .leftJoin(ajustesUsuario, eq(ajustesUsuario.userId, servidoresMcp.propietario))
    .where(and(eq(servidoresMcp.tipo, TIPO_MULTIUSO), isNotNull(servidoresMcp.perfilMcp)));
  const dif = filas
    .map((x) => ({
      fila: x.fila,
      pausar: x.estado !== "active" || pausaVigente(normalizarPreferencias(x.prefs), ahora),
    }))
    .filter((x) => x.pausar !== (x.fila.pausadoEn !== null));
  return recorrer(deps, dif, ahora);
}
