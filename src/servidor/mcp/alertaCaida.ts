/**
 * "SERVER DOWN" EMAIL ALERTS. One pass after each health check (every 5 min).
 * There are TWO different notices, with different thresholds and marks:
 *
 *   A. TO THE PERSON (after 60 straight minutes "offline", `MINUTOS_ANTES_DE_AVISAR`; 12 failed checks): an email to
 *      its owner with the checks they can do. It applies to ANY server of theirs, third-party ones too, and only
 *      if they have the Preferences checkbox on. 60 min is the tolerance with which the scheduler still publishes what was
 *      pending: a shorter outage fixes itself and warning would be a false alarm (and would spend the notice Worker's quota).
 *      `aviso_caida_en` is only recorded if the email is DELIVERED (otherwise it is retried). If the server comes back and
 *      a warning had been sent → a "it is back" email (only once) and the mark is cleared.
 *   B. TO THE OWNER (after 30 min, `MINUTOS_ANTES_DE_AVISAR_TITULAR`): only for PLATFORM servers (never third-party
 *      ones). One email with the count (no names or people) and its own mark `aviso_caida_titular_en`, which is
 *      cleared when the server comes back. It is independent of people's checkbox and of whether they were warned.
 *
 * Cap per pass (`MAX_CORREOS_POR_PASADA`): if everything goes down, the notice Worker's daily quota is not used up; the
 * rest continues on the next pass. Servers the person disconnected or the owner disabled are not warned about.
 */
import { and, eq, inArray, isNotNull, isNull, lte, ne } from "drizzle-orm";
import { anotar } from "../auditoria";
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";
import { avisarCaidaDe, leerPreferencias } from "../ajustes/preferencias";
import { servidoresMcp, user } from "../bd/esquema";
import { mensajeServidorCaido, mensajeServidorRecuperado } from "../correo/mensajeServidorCaido";
import type { Servidor } from "../http/contexto";
import { registrarError } from "../registro";

/**
 * Continuous time offline before warning the owner (12 checks of 5 min). It is the same tolerance with which the
 * scheduler still publishes what was left pending: if the server comes back sooner, nothing is lost and warning would be a
 * false alarm. It applies to ANY server of the person, third-party ones too. The
 * owner separately receives the external watchdog's notice (heartbeat, 30 min) and here only a count of the platform's.
 */
export const MINUTOS_ANTES_DE_AVISAR = 60;
/** Continuous time offline before warning THE OWNER about a platform server (6 checks). */
export const MINUTOS_ANTES_DE_AVISAR_TITULAR = 30;
export const MAX_CORREOS_POR_PASADA = 10;

export interface ResultadoAlertaCaida {
  caidas: number;
  recuperados: number;
  sinEntregar: number;
}

export async function avisarServidoresCaidos(
  srv: Servidor,
  ahora: Date = new Date(),
): Promise<ResultadoAlertaCaida> {
  const bd = srv.bd;
  const r: ResultadoAlertaCaida = { caidas: 0, recuperados: 0, sinEntregar: 0 };
  let correos = 0;

  // 1. Outages that have reached the time and were not warned about.
  const limite = new Date(ahora.getTime() - MINUTOS_ANTES_DE_AVISAR * 60_000);
  const caidas = await bd
    .select({
      id: servidoresMcp.id,
      nombre: servidoresMcp.nombre,
      propietario: servidoresMcp.propietario,
      origen: servidoresMcp.origen,
      desde: servidoresMcp.caidoDesde,
      email: user.email,
      estado: user.estado,
    })
    .from(servidoresMcp)
    .innerJoin(user, eq(user.id, servidoresMcp.propietario))
    .where(
      and(
        eq(servidoresMcp.conectado, true),
        eq(servidoresMcp.desactivadoPorTitular, false),
        eq(servidoresMcp.ultimoEstado, "offline"),
        isNotNull(servidoresMcp.caidoDesde),
        lte(servidoresMcp.caidoDesde, limite),
        isNull(servidoresMcp.avisoCaidaEn),
      ),
    )
    .orderBy(servidoresMcp.caidoDesde);
  for (const c of caidas) {
    if (c.estado !== "active") continue; // suspended or deleted account: it is not written to
    // The person switched this email off (Preferences → Notices): the outage is taken as "already warned" without sending anything,
    // so it is not looked at again every 5 minutes (and so the "it is back" email does not appear either: see below).
    if (!avisarCaidaDe(await leerPreferencias(bd, c.propietario), c.id)) {
      await bd
        .update(servidoresMcp)
        .set({ avisoCaidaEn: ahora })
        .where(and(eq(servidoresMcp.id, c.id), isNull(servidoresMcp.avisoCaidaEn)));
      continue;
    }
    if (correos >= MAX_CORREOS_POR_PASADA) break;
    correos++;
    let entregado = false;
    try {
      const idioma = await idiomaNotificaciones(bd, c.propietario);
      const minutos = (ahora.getTime() - (c.desde ?? ahora).getTime()) / 60_000;
      entregado = (
        await srv.correo.enviar(
          mensajeServidorCaido({
            para: c.email,
            nombreServidor: c.nombre,
            minutos,
            idioma,
            origen: srv.origenPanel,
          }),
        )
      ).entregado;
    } catch {
      registrarError({ mensaje: "alerta_caida_no_enviada" });
    }
    if (!entregado) {
      r.sinEntregar++;
      continue;
    }
    // Only recorded if it is STILL down and unwarned (it may have come back in between).
    const marcado = await bd
      .update(servidoresMcp)
      .set({ avisoCaidaEn: ahora })
      .where(
        and(
          eq(servidoresMcp.id, c.id),
          eq(servidoresMcp.ultimoEstado, "offline"),
          isNull(servidoresMcp.avisoCaidaEn),
        ),
      )
      .returning({ id: servidoresMcp.id });
    if (marcado.length > 0) {
      r.caidas++;
      await anotar(bd, {
        actor: "sistema",
        propietario: c.propietario,
        accion: "servidor.aviso_caida",
        servidor: c.id,
      });
    }
  }

  // 2. PLATFORM servers with ≥ 30 min of outage not yet warned to the owner: ONE email with the count.
  //    No names or personal data; third-party ones never count.
  const limiteTitular = new Date(ahora.getTime() - MINUTOS_ANTES_DE_AVISAR_TITULAR * 60_000);
  const plataforma = await bd
    .select({ id: servidoresMcp.id })
    .from(servidoresMcp)
    .where(
      and(
        eq(servidoresMcp.conectado, true),
        eq(servidoresMcp.desactivadoPorTitular, false),
        ne(servidoresMcp.origen, "external"),
        eq(servidoresMcp.ultimoEstado, "offline"),
        isNotNull(servidoresMcp.caidoDesde),
        lte(servidoresMcp.caidoDesde, limiteTitular),
        isNull(servidoresMcp.avisoCaidaTitularEn),
      ),
    );
  if (plataforma.length > 0) {
    try {
      const [titular] = await bd
        .select({ id: user.id, email: user.email })
        .from(user)
        .where(and(eq(user.rol, "owner"), eq(user.estado, "active")))
        .limit(1);
      if (titular) {
        const n = plataforma.length;
        const entregado = (
          await srv.correo.enviar({
            para: titular.email,
            tipo: "server_down",
            idioma: "es",
            asunto: `${n} servidor(es) de la plataforma caído(s) más de ${MINUTOS_ANTES_DE_AVISAR_TITULAR} min`,
            texto: `${n} servidor(es) de la plataforma llevan más de ${MINUTOS_ANTES_DE_AVISAR_TITULAR} minutos sin responder. Revisa el servidor. A las personas se les avisa por correo cuando pasa una hora.\n\n${srv.origenPanel}`,
          })
        ).entregado;
        // Only recorded if the email was delivered (otherwise it is retried on the next pass).
        if (entregado)
          await bd
            .update(servidoresMcp)
            .set({ avisoCaidaTitularEn: ahora })
            .where(
              and(
                inArray(
                  servidoresMcp.id,
                  plataforma.map((f) => f.id),
                ),
                eq(servidoresMcp.ultimoEstado, "offline"),
                isNull(servidoresMcp.avisoCaidaTitularEn),
              ),
            );
      }
    } catch {
      registrarError({ mensaje: "alerta_caida_titular_no_enviada" });
    }
  }

  // 3. Recovered: a warning had been sent and it responds again → one email and the mark is cleared.
  const vueltos = await bd
    .select({
      id: servidoresMcp.id,
      nombre: servidoresMcp.nombre,
      propietario: servidoresMcp.propietario,
      email: user.email,
      estado: user.estado,
    })
    .from(servidoresMcp)
    .innerJoin(user, eq(user.id, servidoresMcp.propietario))
    .where(
      and(
        isNull(servidoresMcp.caidoDesde),
        isNotNull(servidoresMcp.avisoCaidaEn),
        eq(servidoresMcp.ultimoEstado, "online"),
      ),
    )
    .limit(MAX_CORREOS_POR_PASADA);
  for (const v of vueltos) {
    // The mark is cleared FIRST: even if the email fails it is not retried (a late "it is back" is useless).
    const borrado = await bd
      .update(servidoresMcp)
      .set({ avisoCaidaEn: null })
      .where(and(eq(servidoresMcp.id, v.id), isNotNull(servidoresMcp.avisoCaidaEn)))
      .returning({ id: servidoresMcp.id });
    if (borrado.length === 0 || v.estado !== "active") continue;
    if (!avisarCaidaDe(await leerPreferencias(bd, v.propietario), v.id)) continue;
    try {
      const idioma = await idiomaNotificaciones(bd, v.propietario);
      await srv.correo.enviar(
        mensajeServidorRecuperado({
          para: v.email,
          nombreServidor: v.nombre,
          idioma,
          origen: srv.origenPanel,
        }),
      );
      r.recuperados++;
    } catch {
      registrarError({ mensaje: "alerta_recuperacion_no_enviada" });
    }
  }
  return r;
}
