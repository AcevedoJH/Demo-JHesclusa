/**
 * Detección de EVASIÓN de una penalización por IP (BE-12 a5, doc 11 §12.4). Dos mitades:
 *
 *  1. `guardarHuellasDePenalizacion`: al suspender, bloquear o borrar una cuenta se guardan las huellas de las IP de
 *     sus accesos de los últimos 90 días (sesiones y auditoría), ligadas a la medida.
 *  2. `comprobarEvasion`: cuando una cuenta se registra (y en sus primeros accesos) se compara su IP con esas huellas.
 *     Si coincide, se anota una SEÑAL para que el titular la revise.
 *
 * NUNCA bloquea ni limita nada: con IP compartidas (familia, oficina, datos móviles, VPN) un bloqueo automático
 * castigaría a inocentes (RGPD art. 22). Y nunca falla hacia fuera: un error aquí no debe impedir un registro, un
 * acceso ni una medida.
 */
import { and, eq, gte, isNotNull, ne, or, sql } from "drizzle-orm";
import {
  auditoria,
  huellasPenalizacion,
  medidasCuenta,
  senalesEvasion,
  session,
} from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { huellasDeIp } from "./huellaIp";

const DIA_MS = 24 * 60 * 60_000;
/** Cuánto hacia atrás se miran los accesos de una cuenta al penalizarla. */
export const VENTANA_ACCESOS_DIAS = 90;
/** Una cuenta se vigila en sus primeros accesos solo durante sus primeros días de vida. */
export const DIAS_DE_VIGILANCIA = 7;

export async function guardarHuellasDePenalizacion(
  bd: Bd,
  claveSello: Buffer,
  cuenta: string,
  medida: string,
  ahora: Date,
): Promise<number> {
  const desde = new Date(ahora.getTime() - VENTANA_ACCESOS_DIAS * DIA_MS);
  const deSesiones = await bd
    .select({ ip: session.ipAddress })
    .from(session)
    .where(
      and(eq(session.userId, cuenta), isNotNull(session.ipAddress), gte(session.updatedAt, desde)),
    );
  const deAuditoria = await bd
    .selectDistinct({ ip: auditoria.ip })
    .from(auditoria)
    // Solo lo que HIZO ella (su IP). Las medidas del titular sobre la cuenta llevan la IP del titular.
    .where(and(isNotNull(auditoria.ip), gte(auditoria.cuando, desde), eq(auditoria.actor, cuenta)));
  const vistas = new Map<string, { exacta: string; red: string }>();
  for (const { ip } of [...deSesiones, ...deAuditoria]) {
    const h = ip ? huellasDeIp(claveSello, ip) : null;
    if (h) vistas.set(h.exacta, h);
  }
  if (vistas.size === 0) return 0;
  await bd
    .insert(huellasPenalizacion)
    .values(
      [...vistas.values()].map((h) => ({
        medida,
        huellaIp: h.exacta,
        huellaRed: h.red,
        creadaEn: ahora,
      })),
    )
    .onConflictDoNothing();
  return vistas.size;
}

/**
 * Compara la IP de `cuenta` con las huellas de cuentas penalizadas (que no sean ella misma) y anota una señal por
 * cada medida que coincida (la más fuerte gana). Devuelve cuántas señales hay ahora para esa cuenta nueva.
 */
export async function comprobarEvasion(
  bd: Bd,
  claveSello: Buffer,
  cuenta: string,
  ip: string,
  motivo: "register" | "login",
): Promise<number> {
  try {
    const h = huellasDeIp(claveSello, ip);
    if (!h) return 0;
    const coincidencias = await bd
      .select({
        medida: huellasPenalizacion.medida,
        exacta: sql<boolean>`bool_or(${huellasPenalizacion.huellaIp} = ${h.exacta})`,
      })
      .from(huellasPenalizacion)
      .innerJoin(medidasCuenta, eq(medidasCuenta.id, huellasPenalizacion.medida))
      .where(
        and(
          ne(medidasCuenta.cuenta, cuenta),
          or(eq(huellasPenalizacion.huellaIp, h.exacta), eq(huellasPenalizacion.huellaRed, h.red)),
        ),
      )
      .groupBy(huellasPenalizacion.medida);
    for (const c of coincidencias) {
      const nivel = c.exacta ? "exact" : "network";
      await bd
        .insert(senalesEvasion)
        .values({ cuenta, medida: c.medida, nivel, motivo })
        .onConflictDoUpdate({
          target: [senalesEvasion.cuenta, senalesEvasion.medida],
          // Solo se SUBE de nivel (de red a exacta), nunca se rebaja; y una señal revisada no se reabre.
          set: {
            nivel: sql`case when ${nivel} = 'exact' then 'exact' else ${senalesEvasion.nivel} end`,
          },
        });
    }
    return coincidencias.length;
  } catch {
    return 0; // la detección es un apoyo: jamás debe romper el flujo principal
  }
}
