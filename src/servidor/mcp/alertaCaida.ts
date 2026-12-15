/**
 * ALERTA DE «SERVIDOR CAÍDO» POR CORREO (doc 32; ADR-046). Una pasada tras cada comprobación de salud (cada 5 min):
 *
 *   - Un servidor conectado lleva ≥ 60 min SEGUIDOS «sin conexión» (`caido_desde`, 12 comprobaciones fallidas) y aún no
 *     se avisó de esta caída → correo a su dueño. Solo se anota `aviso_caida_en` si el correo se ENTREGA (si no, se
 *     reintenta en la siguiente pasada). Así no hay falsas alarmas por reinicios puntuales ni correos repetidos.
 *   - Si el servidor vuelve (`caido_desde` vacío) y se había avisado → un correo de «ha vuelto» (una sola vez, con o sin
 *     entrega) y se borra la marca.
 *   - Si el servidor es de la PLATAFORMA (no externo), además se avisa UNA vez al titular con el nombre y el dueño NO:
 *     el titular ya recibe el aviso del vigilante externo; aquí solo el recuento, sin datos de nadie.
 *
 * Límite por pasada (`MAX_CORREOS_POR_PASADA`): si cae todo, no se agota la cuota diaria del Worker de avisos; el
 * resto sigue en la pasada siguiente. Los servidores que la persona desconectó o el titular desactivó no se avisan.
 */
import { and, eq, isNotNull, isNull, lte } from "drizzle-orm";
import { anotar } from "../auditoria";
import { idiomaNotificaciones } from "../ajustes/idiomaNotificaciones";
import { leerPreferencias } from "../ajustes/preferencias";
import { servidoresMcp, user } from "../bd/esquema";
import { mensajeServidorCaido, mensajeServidorRecuperado } from "../correo/mensajeServidorCaido";
import type { Servidor } from "../http/contexto";
import { registrarError } from "../registro";

/**
 * Tiempo seguido sin conexión antes de avisar al dueño (12 comprobaciones de 5 min). Es la misma tolerancia con la que el
 * planificador todavía publica lo que quedó pendiente: si el servidor vuelve antes, no se pierde nada y avisar sería una
 * falsa alarma (cambio del 2026-12-16; antes 30). Es para CUALQUIER servidor de la persona, también los de terceros. El
 * titular recibe aparte el aviso del vigilante externo (latido, 30 min) y aquí solo un recuento de los de la plataforma.
 */
export const MINUTOS_ANTES_DE_AVISAR = 60;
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

  // 1. Caídas que ya llevan el tiempo y no se avisaron.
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
  let plataformaAvisada = 0;
  for (const c of caidas) {
    if (c.estado !== "active") continue; // cuenta suspendida o de baja: no se le escribe
    // La persona apagó este correo (Preferencias → Avisos): se da la caída por «ya avisada» sin enviar nada,
    // para no volver a mirarla cada 5 minutos (y para que tampoco salga el «ha vuelto»: ver más abajo).
    if (!(await leerPreferencias(bd, c.propietario)).notices.email_server_down) {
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
    // Se anota solo si SIGUE caído y sin aviso (en medio pudo volver).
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
      if (c.origen !== "external") plataformaAvisada++;
      await anotar(bd, {
        actor: "sistema",
        propietario: c.propietario,
        accion: "servidor.aviso_caida",
        servidor: c.id,
      });
    }
  }

  // 2. Servidores de la plataforma: un solo correo al titular con el recuento (sin nombres de personas).
  if (plataformaAvisada > 0) {
    try {
      const [titular] = await bd
        .select({ id: user.id, email: user.email })
        .from(user)
        .where(and(eq(user.rol, "owner"), eq(user.estado, "active")))
        .limit(1);
      if (titular) {
        await srv.correo.enviar({
          para: titular.email,
          tipo: "server_down",
          idioma: "es",
          asunto: `${plataformaAvisada} servidor(es) de la plataforma caído(s) más de ${MINUTOS_ANTES_DE_AVISAR} min`,
          texto: `Se ha avisado por correo a ${plataformaAvisada} persona(s) de que su servidor de la plataforma lleva más de ${MINUTOS_ANTES_DE_AVISAR} minutos sin responder. Revisa el servidor.\n\n${srv.origenPanel}`,
        });
      }
    } catch {
      registrarError({ mensaje: "alerta_caida_titular_no_enviada" });
    }
  }

  // 3. Recuperados: se había avisado y vuelve a responder → un correo y se borra la marca.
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
    // Se borra la marca ANTES: aunque el correo falle no se reintenta (un «ha vuelto» tardío no sirve).
    const borrado = await bd
      .update(servidoresMcp)
      .set({ avisoCaidaEn: null })
      .where(and(eq(servidoresMcp.id, v.id), isNotNull(servidoresMcp.avisoCaidaEn)))
      .returning({ id: servidoresMcp.id });
    if (borrado.length === 0 || v.estado !== "active") continue;
    if (!(await leerPreferencias(bd, v.propietario)).notices.email_server_down) continue;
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
