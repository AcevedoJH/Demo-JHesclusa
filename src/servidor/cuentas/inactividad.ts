/**
 * 12-MONTH INACTIVITY. One pass a day (`arranque.ts`):
 *
 *   0. Brings `ultimo_acceso_en` up to date with the most recent thing known about the person: their session or the last use of a
 *      gateway token (sessions are deleted when closed, which is why the datum lives on the account itself).
 *   1. If someone with a notice set became active again, the notice is erased (the clock starts anew).
 *   2. Whoever has gone ≥ 335 days (11 months) without activity gets an email. ONLY if the email is DELIVERED (the Worker
 *      confirms the provider accepted it) is `aviso_inactividad_en` recorded. Without a delivered notice NO deletion is scheduled.
 *   3. Whoever has had the notice for ≥ 30 days AND ≥ 365 days without activity gets their deletion scheduled with the usual 14 days of grace:
 *      the notice's 30 days fall WITHIN the 12 months and the grace comes AFTER.
 *
 * Always left out: the owner, non-active accounts and those that have or had a penalty (they are
 * untouchable, they may be evidence). Eligible people who could not be warned are counted by
 * `contarSinAviso` so the owner can see it in their inbox.
 *
 * Cap per pass (`MAX_AVISOS_POR_PASADA`): the notice Worker has a daily cap on emails; this way a
 * first day with many backlogged accounts does not eat the quota of invitations and verifications.
 */
import { and, eq, inArray, isNotNull, isNull, lte, notExists, sql } from "drizzle-orm";
import { anotar } from "../auditoria";
import { medidasCuenta, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { idiomaElegido } from "../ajustes/idiomaNotificaciones";
import { componerAvisoInactividad } from "../correo/avisoInactividad";
import type { Servidor } from "../http/contexto";
import { DIAS_DE_GRACIA_BAJA } from "../http/manejadoresBaja";

export const DIAS_PARA_AVISO = 335;
export const DIAS_PARA_BAJA = 365;
export const DIAS_ENTRE_AVISO_Y_BAJA = 30;
export const MAX_AVISOS_POR_PASADA = 20;
const DIA_MS = 24 * 60 * 60_000;

export interface ResultadoInactividad {
  avisadas: number;
  /** Eligible people to whom the notice could not be delivered in this pass (retried tomorrow). */
  sinEntregar: number;
  bajasProgramadas: number;
  avisosRetirados: number;
}

/** Who can enter this process: active, not the owner, with no warnings or suspension/block in the history, no pending deletion. */
function elegible(bd: Bd) {
  return and(
    eq(user.estado, "active"),
    sql`${user.rol} <> 'owner'`,
    eq(user.avisosN, 0),
    isNull(user.bajaProgramadaEn),
    notExists(
      bd
        .select({ x: sql`1` })
        .from(medidasCuenta)
        .where(
          and(eq(medidasCuenta.cuenta, user.id), inArray(medidasCuenta.tipo, ["suspend", "block"])),
        ),
    ),
  );
}

const hace = (ahora: Date, dias: number) => new Date(ahora.getTime() - dias * DIA_MS);

/** How many eligible accounts have gone ≥ 11 months without activity and have NO delivered notice (for the owner's inbox). */
export async function contarSinAviso(bd: Bd, ahora: Date = new Date()): Promise<number> {
  const [r] = await bd
    .select({ n: sql<number>`count(*)::int` })
    .from(user)
    .where(
      and(
        elegible(bd),
        isNull(user.avisoInactividadEn),
        lte(user.ultimoAccesoEn, hace(ahora, DIAS_PARA_AVISO)),
      ),
    );
  return r?.n ?? 0;
}

export async function revisarInactividad(
  srv: Servidor,
  ahora: Date = new Date(),
): Promise<ResultadoInactividad> {
  const bd = srv.bd;
  const r: ResultadoInactividad = {
    avisadas: 0,
    sinEntregar: 0,
    bajasProgramadas: 0,
    avisosRetirados: 0,
  };

  // 0. The most recent thing known about each ACTIVE account (it never goes backwards: `greatest`). Non-active ones are untouchable
  //    (database trigger, migration 0018) and do not enter this process.
  await bd.execute(sql`
    update "user" u set "ultimo_acceso_en" = greatest(
      coalesce(u."ultimo_acceso_en", u."created_at"),
      coalesce((select max(s."updated_at") from "session" s where s."user_id" = u."id"), u."created_at"),
      coalesce((select max(t."ultimo_uso") from "tokens_gateway" t where t."propietario" = u."id"), u."created_at")
    ) where u."estado" = 'active'`);

  // 1. They came back after the notice (and no deletion is under way): the notice is forgotten.
  const retirados = await bd
    .update(user)
    .set({ avisoInactividadEn: null })
    .where(
      and(
        eq(user.estado, "active"),
        isNotNull(user.avisoInactividadEn),
        isNull(user.bajaProgramadaEn),
        sql`${user.ultimoAccesoEn} > ${user.avisoInactividadEn}`,
      ),
    )
    .returning({ id: user.id });
  r.avisosRetirados = retirados.length;

  // 2. Warn whoever reaches 11 months.
  const candidatas = await bd
    .select({ id: user.id, email: user.email, ultimo: user.ultimoAccesoEn })
    .from(user)
    .where(
      and(
        elegible(bd),
        isNull(user.avisoInactividadEn),
        lte(user.ultimoAccesoEn, hace(ahora, DIAS_PARA_AVISO)),
      ),
    )
    .orderBy(user.ultimoAccesoEn)
    .limit(MAX_AVISOS_POR_PASADA);
  for (const c of candidatas) {
    // Deadline = the one satisfying both rules: 12 months without activity AND at least 30 days from today.
    const limite = new Date(
      Math.max(
        (c.ultimo ?? ahora).getTime() + DIAS_PARA_BAJA * DIA_MS,
        ahora.getTime() + DIAS_ENTRE_AVISO_Y_BAJA * DIA_MS,
      ),
    );
    let entregado = false;
    try {
      const { asunto, texto } = componerAvisoInactividad(
        {
          urlPanel: srv.origenPanel,
          fechaLimite: limite.toISOString().slice(0, 10),
          diasGracia: DIAS_DE_GRACIA_BAJA,
        },
        await idiomaElegido(bd, c.id),
      );
      entregado = (await srv.correo.enviar({ para: c.email, asunto, texto, tipo: "inactivity" }))
        .entregado;
    } catch {
      entregado = false;
    }
    if (!entregado) {
      r.sinEntregar++;
      continue;
    }
    // Recorded only if the account is STILL eligible (it may have signed in or been penalised in between).
    const marcada = await bd
      .update(user)
      .set({ avisoInactividadEn: ahora })
      .where(and(eq(user.id, c.id), elegible(bd), isNull(user.avisoInactividadEn)))
      .returning({ id: user.id });
    if (marcada.length > 0) {
      r.avisadas++;
      await anotar(bd, { actor: "sistema", propietario: c.id, accion: "cuenta.aviso_inactividad" });
    }
  }

  // 3. Schedule the deletion: notice delivered ≥ 30 days ago AND ≥ 365 days without activity.
  const vencidas = await bd
    .update(user)
    .set({ bajaProgramadaEn: new Date(ahora.getTime() + DIAS_DE_GRACIA_BAJA * DIA_MS) })
    .where(
      and(
        elegible(bd),
        isNotNull(user.avisoInactividadEn),
        lte(user.avisoInactividadEn, hace(ahora, DIAS_ENTRE_AVISO_Y_BAJA)),
        lte(user.ultimoAccesoEn, hace(ahora, DIAS_PARA_BAJA)),
      ),
    )
    .returning({ id: user.id });
  for (const v of vencidas) {
    r.bajasProgramadas++;
    await anotar(bd, { actor: "sistema", propietario: v.id, accion: "cuenta.baja_inactividad" });
  }
  return r;
}
