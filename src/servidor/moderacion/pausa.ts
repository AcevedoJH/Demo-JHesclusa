/**
 * Pausa de moderación de los servidores multiuso de una persona (BE-16 · P-1).
 *
 * Idea: el estado DESEADO sale de la cuenta. Si la persona NO está activa (suspendida o bloqueada), todos sus perfiles
 * en el MCP multiuso deben estar PAUSADOS; si está activa, ninguno. La columna `servidores_mcp.pausado_en` guarda lo
 * que el MCP CONFIRMÓ. El reconciliador compara las dos cosas y llama a `pause`/`resume` solo donde difieren.
 *
 * Por qué así y no «llamar y olvidar»:
 *  - La suspensión vale AUNQUE el MCP no conteste: el gateway ya rechaza el token de una cuenta suspendida. Si el MCP
 *    está caído, la medida se aplica igual y el reconciliador lo reintenta en cada comprobación periódica.
 *  - Es idempotente: se puede llamar las veces que haga falta (tras cada medida y cada pocos minutos) sin efectos raros.
 *  - Nada se borra: pausar conserva configuración, colas y evidencia. Solo cierra la puerta.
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
  /** Perfiles que quedaron pausados en esta pasada. */
  pausados: number;
  /** Perfiles que se reanudaron en esta pasada. */
  reanudados: number;
  /** Perfiles que el MCP no pudo atender: se reintentarán en la siguiente comprobación. */
  pendientes: number;
}

/** Iguala UN servidor con lo deseado. Devuelve qué hizo. Si el MCP no contesta lanza el error (lo cuenta quien llama). */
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
    // 404: el perfil ya no existe en el MCP; no hay nada que pausar ni reanudar.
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
      // Sin detalles: el error podría llevar direcciones internas.
      registrarError({ mensaje: "pausa_perfil_pendiente" });
    }
  }
  return r;
}

/** Concilia los servidores multiuso de UNA persona (tras una medida). */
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
  // Pausado si la CUENTA no está activa (moderación) o si la persona activó su pausa general («modo vacaciones»).
  const vacaciones = pausaVigente(await leerPreferencias(deps.bd, idPersona), ahora);
  return recorrer(
    deps,
    filas.map((fila) => ({ fila, pausar: p.estado !== "active" || vacaciones })),
    ahora,
  );
}

/**
 * Concilia a TODAS las personas: reintenta lo que el MCP no pudo atender antes. Solo mira lo que difiere (perfiles de
 * cuentas no activas sin pausa confirmada, y perfiles pausados de cuentas ya activas), así que es barato.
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
