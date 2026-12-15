/**
 * BUZÓN DE AVISOS — la lógica del servidor (BE-9 v2, ADR-032).
 *
 * Cómo se piensa, en tres ideas:
 *   1. Una CONDICIÓN es un hecho que conviene saber («no tienes 2FA», «el token de Instagram caduca en 9 días»,
 *      «el servidor X no responde»). Se calculan SIEMPRE a partir del estado real (base de datos), nunca se
 *      «recuerdan» aparte: así no pueden quedar desfasadas.
 *   2. SINCRONIZAR compara las condiciones de ahora con los avisos que ya hay guardados:
 *        - condición nueva            → se crea el aviso (una sola vez: no se duplica);
 *        - condición que sigue        → se actualiza lo que cambió (p. ej. los días) y se deja tal cual lo demás;
 *        - aviso cuya condición ya no se cumple → se marca RESUELTO (desaparece solo).
 *   3. La persona solo hace dos cosas: marcar como VISTO (abrir el buzón) y DESCARTAR.
 *
 * Las condiciones se calculan con una función pura (`condicionesDe`): mismas entradas, mismas condiciones; por eso
 * se prueba fácil y no toca la red ni la base de datos.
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

/** Tipos estables: la interfaz elige el texto según el tipo (y lo traduce); el servidor no manda frases. */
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

/** Plazo de rotación del token de administración del MCP (doc 36 · R3) y cuándo el retraso pasa a crítico. */
export const AVISO_MCP_TOKEN_DIAS = 30;
export const AVISO_MCP_TOKEN_CRITICO_DIAS = 45;

/** Un token (de Instagram o de gateway) con 3 días o menos pasa a «crítico». */
export const AVISO_TOKEN_CRITICO_DIAS = 3;
/** Un token de gateway ya caducado se sigue avisando este tiempo (después ya no aporta nada). */
export const DIAS_AVISO_TOKEN_CADUCADO = 30;

/** Una condición detectada ahora mismo. `datos` solo lleva lo imprescindible para redactar el texto (sin secretos). */
export interface Condicion {
  clave: string;
  tipo: TipoAviso;
  severidad: SeveridadAviso;
  datos: Record<string, string | number>;
}

/** Lo mínimo que hace falta saber de cada servidor para decidir si genera avisos. */
export interface ServidorParaAvisos {
  id: string;
  nombre: string;
  tipo: string;
  conectado: boolean;
  desactivadoPorTitular: boolean;
  ultimoEstado: string | null;
  /** Desde cuándo no responde (ISO), si se sabe: va en el aviso («caído desde…, lleva…»). */
  caidoDesde?: string | null;
  tokenExternoEmitidoEn: string | null;
  /** Días que vale el token de Instagram desde que se emitió (por defecto 60). */
  tokenVigenciaDias?: number;
  /** Antelación del aviso de caducidad (3, 7, 14 o 30); `null`/ausente = sin aviso para este servidor. */
  tokenAvisoDias?: number | null;
  /** Solo multiuso: cuántas propuestas fallaron (`null`/ausente = no se pudo consultar: no se inventa el aviso). */
  propuestasFallidas?: number | null;
}

/**
 * Lo que se sabe del servicio MCP multiuso (solo para el TITULAR, que es quien lo administra). `null` en `estado` =
 * «no se pudo consultar ahora»: en ese caso no se inventa ningún aviso que dependa de ello.
 */
export interface ServicioParaAvisos {
  /** Fecha (AAAA-MM-DD) anotada en el panel al establecer el secreto maestro; `null` = sin anotar. */
  rotadoEn: string | null;
  estado: EstadoMcp | null;
}

/** Lo mínimo de un token de gateway para decidir si avisa de su caducidad. */
export interface TokenGatewayParaAvisos {
  id: string;
  nombre: string;
  revocado: boolean;
  /** Instante de caducidad (ms); `null` = no caduca. */
  expiraEn: number | null;
  /** Antelación del aviso (3, 7, 14 o 30); `null` = sin aviso para este token. */
  avisoDias: number | null;
}

export interface EntradaCondiciones {
  dosFactores: boolean;
  servidores: ServidorParaAvisos[];
  /** Solo si la persona es titular y existe el servicio multiuso. */
  servicioMcp?: ServicioParaAvisos;
  /**
   * Solo el TITULAR: cuántas cuentas llevan ≥ 11 meses inactivas y NO se les pudo entregar el aviso (doc 20 §3.8b).
   * No se programa su baja; decide el titular (p. ej. contactarlas por otra vía).
   */
  inactivasSinAviso?: number;
  /** Preferencias de avisos de la persona (silenciados y antelación); sin ellas, los valores por defecto. */
  preferencias?: Pick<PreferenciasAvisos, "muted_types" | "token_alerts">;
  /** Tokens de gateway de la persona (para avisar de su caducidad). */
  tokensGateway?: TokenGatewayParaAvisos[];
  ahora?: number;
}

/** Días completos transcurridos desde una fecha AAAA-MM-DD (0 si es hoy o futura). */
function diasDesde(fecha: string, ahora: number): number {
  return Math.max(0, Math.floor((ahora - Date.parse(`${fecha}T00:00:00Z`)) / 86_400_000));
}

/** Convierte el estado real de la cuenta en la lista de condiciones activas. Función PURA. */
export function condicionesDe(e: EntradaCondiciones): Condicion[] {
  const lista: Condicion[] = [];

  // 1. Verificación en dos pasos sin activar (recomendación; no bloquea nada).
  if (!e.dosFactores) {
    lista.push({ clave: "dos_factores", tipo: "two_factor_missing", severidad: "warn", datos: {} });
  }

  // Un servidor desconectado por la persona (ADR-031) o desactivado por el titular no da avisos.
  const vivos = e.servidores.filter((s) => s.conectado && !s.desactivadoPorTitular);

  // 2. Token de Instagram (solo si la persona activó este aviso en Preferencias; se activa solo al guardar un
  //    servidor con «avísame»). Cada servidor trae SU antelación: se avisa del MÁS próximo a caducar de los que
  //    tienen aviso. La fecha del token solo se pide en servidores con cola (el del propio titular) y en el multiuso.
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
    // Sin fecha anotada no se puede avisar de la caducidad (el fallo sería silencioso): se avisa de eso.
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

  // 2b. Tokens de gateway (los de Claude Code…): solo si activó este aviso y el token tiene «avísame».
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

  // 3. Servidor conectado que no responde: un aviso por servidor.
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

  // 3b. Propuestas FALLIDAS de un servidor multiuso (un envío que no salió). Un aviso por servidor; desaparece
  //     solo cuando ya no queda ninguna fallida (se reabre o se limpia en el MCP).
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

  // 4. Token de administración del MCP multiuso (solo el titular). Tres hechos distintos, tres avisos:
  //    - la fecha (la del panel o la que el MCP dice tener) no consta → no se puede avisar de la caducidad;
  //    - lleva más de 30 días → toca rotarlo;
  //    - hay una rotación a medias (ADMIN_TOKEN_NEXT puesto y el panel ya usa el nuevo) → hay que terminarla.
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
  // 5. Cuentas inactivas a las que no se pudo avisar (solo titular): su baja queda parada hasta que él decida.
  if ((e.inactivasSinAviso ?? 0) > 0) {
    lista.push({
      clave: "inactividad_sin_aviso",
      tipo: "inactivity_unnotified",
      severidad: "warn",
      datos: { count: e.inactivasSinAviso ?? 0 },
    });
  }
  // Lo que la persona silenció no aparece… salvo lo CRÍTICO: un token a punto de caducar o un servicio parado se ve siempre.
  const silenciados = new Set<string>(e.preferencias?.muted_types ?? []);
  return lista.filter((c) => c.severidad === "critical" || !silenciados.has(c.tipo));
}

/** Cuánto dura la última respuesta de `/status` antes de volver a preguntar (los avisos se recalculan a menudo). */
const CACHE_ESTADO_MS = 5 * 60_000;
const cacheEstado = new Map<string, { hasta: number; estado: EstadoMcp | null }>();
/** Solo para las pruebas: olvida lo consultado. */
export function olvidarEstadoMcp(): void {
  cacheEstado.clear();
}

/** Consulta `/status` con tiempo máximo y caché corta. Un fallo NO es un aviso aquí (de eso ya se ocupa «offline»). */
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

/** Cuántas propuestas fallidas tiene un servidor multiuso (`null` = no se pudo consultar). */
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

/** Lee el estado real de la persona y calcula sus condiciones (refresca la salud de los servidores vivos). */
export async function leerCondiciones(srv: Servidor, idUsuario: string): Promise<Condicion[]> {
  const [persona] = await srv.bd
    .select({ dosFactores: user.twoFactorEnabled, rol: user.rol })
    .from(user)
    .where(eq(user.id, idUsuario));
  const filas = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, idUsuario));
  // Igual que `GET /sections`: solo se actualiza el estado de los que están vivos.
  const alDia = await Promise.all(
    filas.map((f) => (f.conectado && !f.desactivadoPorTitular ? conEstadoAlDia(srv, f) : f)),
  );
  // Propuestas fallidas de cada servidor multiuso vivo (con tiempo máximo; si no contesta, no se inventa el aviso).
  const fallidas = await Promise.all(
    alDia.map((f) =>
      f.tipo === "multipurpose" && f.conectado && !f.desactivadoPorTitular
        ? contarFallidas(srv, f)
        : Promise.resolve(null),
    ),
  );
  // El servicio multiuso solo lo administra el titular: al resto de personas no se les habla de él.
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

/** Qué cambió al sincronizar: sirve para avisar en tiempo real (SSE) solo de lo que de verdad cambió. */
export interface CambiosAvisos {
  creados: FilaAviso[];
  actualizados: FilaAviso[];
  resueltos: FilaAviso[];
}

const ORDEN_SEVERIDAD: Record<string, number> = { critical: 0, warn: 1, info: 2 };
const mismosDatos = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Pone los avisos guardados al día con las condiciones de ahora (ver la explicación arriba). Va en una
 * transacción para que dos peticiones a la vez no dupliquen nada; el índice único parcial de la tabla es la red
 * de seguridad por si aun así se cruzaran.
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
        // Si empeora (de «warn» a «critical») vuelve a contar como sin ver: merece que se note otra vez.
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

    // Lo que ya no se cumple se marca como resuelto (queda como historial, no se borra).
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

/** Los avisos que se muestran: activos y no descartados, lo más grave primero y, a igualdad, lo más reciente. */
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

/** Abrir el buzón: marca como vistos todos los avisos visibles que aún no lo estaban. Devuelve cuántos. */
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

/** Descartar un aviso de la persona. Devuelve `false` si no existe, no es suyo o ya no está activo. */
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

/** Cómo se ve un aviso desde el navegador (sin `propietario` ni campos internos). */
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
