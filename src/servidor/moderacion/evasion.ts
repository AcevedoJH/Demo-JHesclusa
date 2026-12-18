/**
 * Detection of EVASION of a penalty by IP. Two halves:
 *
 *  1. `guardarHuellasDePenalizacion`: when an account is suspended, blocked or deleted, the fingerprints of the IPs of
 *     its sign-ins of the last 90 days (sessions and audit trail) are stored, tied to the measure.
 *  2. `comprobarEvasion`: when an account registers (and on its first sign-ins) its IP is compared with those fingerprints.
 *     If it matches, a SIGNAL is recorded for the owner to review.
 *
 * It NEVER blocks or limits anything: with shared IPs (family, office, mobile data, VPN) an automatic block
 * would punish innocent people (GDPR art. 22). And it never fails outwards: an error here must not prevent a registration, a
 * sign-in or a measure.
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
/** How far back an account's sign-ins are looked at when penalising it. */
export const VENTANA_ACCESOS_DIAS = 90;
/** An account is watched on its first sign-ins only during its first days of life. */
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
    // Only what SHE did (her IP). The owner's measures on the account carry the owner's IP.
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
 * Compares the IP of `cuenta` with the fingerprints of penalised accounts (other than itself) and records one signal for
 * each measure that matches (the strongest wins). Returns how many signals there are now for that new account.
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
          // The level only goes UP (from network to exact), never down; and a reviewed signal is not reopened.
          set: {
            nivel: sql`case when ${nivel} = 'exact' then 'exact' else ${senalesEvasion.nivel} end`,
          },
        });
    }
    return coincidencias.length;
  } catch {
    return 0; // detection is a support: it must never break the main flow
  }
}
