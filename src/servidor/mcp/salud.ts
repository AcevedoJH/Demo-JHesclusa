/**
 * Health of the MCP servers: check whether they respond, store the result and repeat it every
 * few minutes in the background. This way the server list comes from the database and the state is up to date
 * even if nobody has the panel open.
 *
 *  - "Offline" (`ultimo_estado = offline`) is what HAPPENS: the server does not respond.
 *  - "Disconnected" (`conectado = false`) is what the person DECIDES: it is never checked.
 */
import { registrarError } from "../registro";
import { and, eq, isNotNull, or } from "drizzle-orm";
import { anotar } from "../auditoria";
import { servidoresMcp, user } from "../bd/esquema";
import type { Servidor } from "../http/contexto";
import { clienteDe, contextoTokenMcp } from "../http/manejadoresCola";
import { marcarSiCambio } from "../confianza/reconfirmacion";
import { conciliarPausaTodas } from "../moderacion/pausa";
import { clienteDelServicio, obtenerServicioMcpPorId } from "./servicioMcp";
import { TIPO_MULTIUSO } from "./servidorMultiuso";
import { fetchDeExterno, sondearExterno } from "./sondaExterna";

type FilaServidor = typeof servidoresMcp.$inferSelect;
export type DepsSalud = Pick<Servidor, "bd" | "boveda" | "fetchMcp" | "fetchExterno">;

/** After this time, the stored state is considered old. It is also the pace of the periodic check. */
export const VALIDEZ_ESTADO_MS = 5 * 60_000;
/** Deadline of each check: if the server does not answer before, it is recorded as "offline". */
export const PLAZO_COMPROBACION_MS = 3_000;
/** Minimum between two on-demand checks by the person of the same server (avoids hammering the MCP). */
export const ESPERA_ENTRE_COMPROBACIONES_MS = 5_000;

/** Can this server be asked something (and does it make sense to)? */
export const sePuedeComprobar = (f: FilaServidor): boolean =>
  f.conectado &&
  !f.desactivadoPorTitular &&
  (f.tipo === "approval-queue" || f.tipo === TIPO_MULTIUSO || f.origen === "external");

/** Deadline of an EXTERNAL server's check (a full MCP connection over the internet). */
export const PLAZO_COMPROBACION_EXTERNO_MS = 6_000;

/** An external server has no administration API: it is checked with a real MCP connection (initialize + tools/list). */
async function comprobarExterno(
  deps: DepsSalud,
  f: FilaServidor,
  ahora: number,
): Promise<Partial<FilaServidor>> {
  try {
    if (!f.urlMcp || !f.tokenMcpCifrado || !f.host) throw new Error("sin_direccion");
    const token = deps.boveda.descifrar(f.tokenMcpCifrado, contextoTokenMcp(f.id));
    const r = await sondearExterno(
      f.urlMcp,
      token,
      fetchDeExterno(deps, f.host),
      PLAZO_COMPROBACION_EXTERNO_MS,
    );
    // Did what the person signed change? Then it is flagged and the gateway rejects it until re-confirmed.
    const cambio = await marcarSiCambio(deps.bd, f, r.herramientas);
    return {
      ultimoEstado: "online",
      ultimaComprobacion: new Date(ahora),
      ...(cambio ? { requiereReconfirmacion: true } : {}),
      herramientasN: r.herramientas.length,
      versionServidor: (r.versionServidor ?? "").slice(0, 40) || null,
    };
  } catch {
    return { ultimoEstado: "offline", ultimaComprobacion: new Date(ahora) };
  }
}

/**
 * A multipurpose server has no manifest of its own: it "responds" if the MCP answers to the service credential and its
 * profile exists (it is asked for what it has enabled: cheap and returns no secrets).
 */
async function comprobarMultiuso(
  deps: DepsSalud,
  f: FilaServidor,
  ahora: number,
): Promise<Partial<FilaServidor>> {
  try {
    if (!f.servicioId || !f.perfilMcp) throw new Error("sin_perfil");
    const servicio = await obtenerServicioMcpPorId(deps.bd, f.servicioId);
    if (!servicio) throw new Error("sin_servicio");
    await clienteDelServicio(deps.boveda, servicio, deps.fetchMcp).modulosActivos(f.perfilMcp);
    return { ultimoEstado: "online", ultimaComprobacion: new Date(ahora) };
  } catch {
    return { ultimoEstado: "offline", ultimaComprobacion: new Date(ahora) };
  }
}

/**
 * Asks the server NOW (its manifest), stores the result and returns the updated row. If it changes from
 * "online" to "offline" (or the other way round) it is left in the audit trail (only that change: no noise). Disconnected servers
 * or ones without an administration API are returned as they are.
 */
export async function comprobarServidor(
  deps: DepsSalud,
  fila: FilaServidor,
  ahora: number = Date.now(),
): Promise<FilaServidor> {
  if (!sePuedeComprobar(fila)) return fila;
  let cambios: Partial<FilaServidor>;
  if (fila.origen === "external") {
    cambios = await comprobarExterno(deps, fila, ahora);
  } else if (fila.tipo === TIPO_MULTIUSO) {
    cambios = await comprobarMultiuso(deps, fila, ahora);
  } else {
    try {
      const m = await clienteDe(deps, fila).manifiesto(PLAZO_COMPROBACION_MS);
      cambios = {
        ultimoEstado: "online",
        ultimaComprobacion: new Date(ahora),
        versionServidor: m.version.slice(0, 40),
        versionContrato: m.contract_version.slice(0, 20),
      };
    } catch {
      cambios = { ultimoEstado: "offline", ultimaComprobacion: new Date(ahora) };
    }
  }
  // Continuous outage: when it began is recorded (the first failed check) and cleared when it responds again.
  if (cambios.ultimoEstado === "offline") cambios.caidoDesde = fila.caidoDesde ?? new Date(ahora);
  else if (cambios.ultimoEstado === "online") {
    cambios.caidoDesde = null;
    cambios.avisoCaidaTitularEn = null; // the next outage will warn the owner again
  }
  await deps.bd.update(servidoresMcp).set(cambios).where(eq(servidoresMcp.id, fila.id));
  const antes = fila.ultimoEstado;
  if (antes !== null && antes !== cambios.ultimoEstado) {
    await anotar(deps.bd, {
      actor: "sistema",
      propietario: fila.propietario,
      accion: "servidor.cambio_estado",
      servidor: fila.id,
      detalles: { de: antes, a: cambios.ultimoEstado ?? null },
    });
  }
  return { ...fila, ...cambios };
}

/** The same, but only if the stored state is old (or does not exist). */
export async function conEstadoAlDia(
  deps: DepsSalud,
  fila: FilaServidor,
  ahora: number = Date.now(),
): Promise<FilaServidor> {
  const reciente =
    fila.ultimaComprobacion !== null &&
    ahora - fila.ultimaComprobacion.getTime() < VALIDEZ_ESTADO_MS;
  return reciente ? fila : comprobarServidor(deps, fila, ahora);
}

/**
 * Checks all the connected servers (of all the people). A failure in one does not prevent checking the
 * others. Returns how many were checked.
 */
export async function comprobarTodos(deps: DepsSalud, ahora: number = Date.now()): Promise<number> {
  // Moderation: retries the pauses/resumptions the MCP could not handle when the measure was taken.
  try {
    await conciliarPausaTodas(deps, new Date(ahora));
  } catch {
    registrarError({ mensaje: "pausa_no_conciliada" });
  }
  const candidatas = await deps.bd
    .select()
    .from(servidoresMcp)
    .where(
      and(
        eq(servidoresMcp.conectado, true),
        eq(servidoresMcp.desactivadoPorTitular, false),
        or(
          eq(servidoresMcp.tipo, "approval-queue"),
          eq(servidoresMcp.tipo, TIPO_MULTIUSO),
          eq(servidoresMcp.origen, "external"),
        ),
      ),
    );
  // A suspended account generates no traffic towards third-party servers.
  const suspendidas = new Set(
    (await deps.bd.select({ id: user.id }).from(user).where(isNotNull(user.suspendidoEn))).map(
      (u) => u.id,
    ),
  );
  const filas = candidatas.filter(
    (f) => f.origen !== "external" || !suspendidas.has(f.propietario),
  );
  let hechos = 0;
  await Promise.all(
    filas.map(async (f) => {
      try {
        await comprobarServidor(deps, f, ahora);
        hechos += 1;
      } catch {
        // No details: the error could carry internal addresses.
        registrarError({ mensaje: "salud_servidor_no_comprobada" });
      }
    }),
  );
  return hechos;
}

/**
 * Repeats a task every `cadaMs` (the first time after `primeraMs`), without overlapping itself and without
 * preventing the process from ending. Returns the function that stops it.
 */
export function programarPeriodica(
  tarea: () => Promise<unknown>,
  cadaMs: number,
  primeraMs: number,
): () => void {
  let ocupada = false;
  const correr = async () => {
    if (ocupada) return;
    ocupada = true;
    try {
      await tarea();
    } catch {
      registrarError({ mensaje: "tarea_periodica_fallida" });
    } finally {
      ocupada = false;
    }
  };
  const primera = setTimeout(() => void correr(), primeraMs);
  const repetida = setInterval(() => void correr(), cadaMs);
  primera.unref();
  repetida.unref();
  return () => {
    clearTimeout(primera);
    clearInterval(repetida);
  };
}
