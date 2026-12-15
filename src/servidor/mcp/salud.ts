/**
 * Salud de los servidores MCP (BE-5, paso 5.2): comprobar si responden, guardar el resultado y repetirlo cada
 * pocos minutos en segundo plano. Así la lista de servidores sale de la base de datos y el estado está al día
 * aunque nadie tenga el panel abierto.
 *
 *  - «Sin conexión» (`ultimo_estado = offline`) es lo que PASA: el servidor no responde.
 *  - «Desconectado» (`conectado = false`) es lo que DECIDE la persona (ADR-031): no se comprueba nunca.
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

/** Pasado este tiempo, el estado guardado se considera viejo. También es el ritmo de la comprobación periódica. */
export const VALIDEZ_ESTADO_MS = 5 * 60_000;
/** Plazo de cada comprobación: si el servidor no responde antes, se anota «sin conexión». */
export const PLAZO_COMPROBACION_MS = 3_000;
/** Mínimo entre dos comprobaciones a petición de la persona del mismo servidor (evita machacar al MCP). */
export const ESPERA_ENTRE_COMPROBACIONES_MS = 5_000;

/** ¿Se puede (y tiene sentido) preguntarle algo a este servidor? */
export const sePuedeComprobar = (f: FilaServidor): boolean =>
  f.conectado &&
  !f.desactivadoPorTitular &&
  (f.tipo === "approval-queue" || f.tipo === TIPO_MULTIUSO || f.origen === "external");

/** Plazo de la comprobación de un servidor EXTERNO (una conexión MCP completa por internet). */
export const PLAZO_COMPROBACION_EXTERNO_MS = 6_000;

/** Un externo no tiene API de administración: se comprueba con una conexión MCP real (initialize + tools/list). */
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
    // ¿Cambió lo que firmó la persona? Entonces queda marcado y el gateway lo rechaza hasta reconfirmar.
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
 * Un servidor multiuso no tiene manifiesto propio: «responde» si el MCP contesta a la credencial de servicio y su
 * perfil existe (se le pide lo que tiene activado: es barato y no devuelve secretos).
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
 * Pregunta AHORA al servidor (su manifiesto), guarda el resultado y devuelve la fila actualizada. Si cambia de
 * «en línea» a «sin conexión» (o al revés) lo deja en la auditoría (solo ese cambio: sin ruido). Lo desconectado
 * o sin API de administración se devuelve tal cual.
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
  // Caída continua: se anota cuándo empezó (la primera comprobación fallida) y se borra al volver a responder.
  if (cambios.ultimoEstado === "offline") cambios.caidoDesde = fila.caidoDesde ?? new Date(ahora);
  else if (cambios.ultimoEstado === "online") {
    cambios.caidoDesde = null;
    cambios.avisoCaidaTitularEn = null; // la próxima caída volverá a avisar al titular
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

/** Lo mismo, pero solo si el estado guardado es viejo (o no existe). */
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
 * Comprueba todos los servidores conectados (de todas las personas). Un fallo en uno no impide comprobar los
 * demás. Devuelve cuántos se comprobaron.
 */
export async function comprobarTodos(deps: DepsSalud, ahora: number = Date.now()): Promise<number> {
  // Moderación: reintenta las pausas/reanudaciones que el MCP no pudo atender cuando se tomó la medida.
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
  // Una cuenta suspendida no genera tráfico hacia servidores de terceros (BE-6, 6.8).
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
        // Sin detalles: el error podría llevar direcciones internas.
        registrarError({ mensaje: "salud_servidor_no_comprobada" });
      }
    }),
  );
  return hechos;
}

/**
 * Repite una tarea cada `cadaMs` (la primera vez a los `primeraMs`), sin solaparla consigo misma y sin
 * impedir que el proceso termine. Devuelve la función que la detiene.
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
