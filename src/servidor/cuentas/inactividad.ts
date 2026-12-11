/**
 * INACTIVIDAD DE 12 MESES (doc 20 §3.8b, decisión D4). Una pasada al día (`arranque.ts`):
 *
 *   0. Pone al día `ultimo_acceso_en` con lo más reciente que se sepa de la persona: su sesión o el último uso de un
 *      token de gateway (las sesiones se borran al cerrarse, por eso el dato vive en la propia cuenta).
 *   1. Si alguien con aviso puesto volvió a tener actividad, se borra el aviso (el reloj empieza de nuevo).
 *   2. A quien lleva ≥ 335 días (11 meses) sin actividad le manda un correo. SOLO si el correo se ENTREGA (el Worker
 *      confirma que Brevo lo aceptó) se anota `aviso_inactividad_en`. Sin aviso entregado NO se programa ninguna baja.
 *   3. A quien tiene el aviso con ≥ 30 días Y ≥ 365 días sin actividad le programa la baja con los 14 días de gracia
 *      de siempre (BE-14): los 30 días del aviso caen DENTRO de los 12 meses y la gracia viene DESPUÉS.
 *
 * Quedan fuera, siempre: el titular, las cuentas no activas y las que tienen o tuvieron una penalización (son
 * intocables, pueden ser evidencia). Las personas elegibles a las que no se ha podido avisar las cuenta
 * `contarSinAviso` para que el titular lo vea en su buzón.
 *
 * Límite por pasada (`MAX_AVISOS_POR_PASADA`): el Worker de avisos tiene un tope diario de correos (doc 39); así un
 * primer día con muchas cuentas atrasadas no se come la cuota de invitaciones y verificaciones.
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
  /** Elegibles a las que no se pudo entregar el aviso en esta pasada (se reintenta mañana). */
  sinEntregar: number;
  bajasProgramadas: number;
  avisosRetirados: number;
}

/** Quién puede entrar en este proceso: activa, no titular, sin avisos ni suspensión/bloqueo en el historial, sin baja. */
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

/** Cuántas cuentas elegibles llevan ≥ 11 meses sin actividad y NO tienen aviso entregado (para el buzón del titular). */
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

  // 0. Lo más reciente que se sabe de cada cuenta ACTIVA (nunca retrocede: `greatest`). Las no activas son intocables
  //    (trigger de la BD, migración 0018) y no entran en este proceso.
  await bd.execute(sql`
    update "user" u set "ultimo_acceso_en" = greatest(
      coalesce(u."ultimo_acceso_en", u."created_at"),
      coalesce((select max(s."updated_at") from "session" s where s."user_id" = u."id"), u."created_at"),
      coalesce((select max(t."ultimo_uso") from "tokens_gateway" t where t."propietario" = u."id"), u."created_at")
    ) where u."estado" = 'active'`);

  // 1. Volvió después del aviso (y no hay baja en marcha): se olvida el aviso.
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

  // 2. Avisar a quien llega a los 11 meses.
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
    // Fecha límite = la que cumpla las dos reglas: 12 meses sin actividad Y al menos 30 días desde hoy.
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
    // Se anota solo si la cuenta SIGUE siendo elegible (en medio pudo entrar o ser penalizada).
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

  // 3. Programar la baja: aviso entregado hace ≥ 30 días Y ≥ 365 días sin actividad.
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
