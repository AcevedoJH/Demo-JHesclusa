/**
 * ALERTAS DE «SERVIDOR CAÍDO» POR CORREO (doc 32; ADR-046). Una pasada tras cada comprobación de salud (cada 5 min).
 * Hay DOS avisos distintos, con umbrales y marcas distintos:
 *
 *   A. A LA PERSONA (a los 60 min seguidos «sin conexión», `MINUTOS_ANTES_DE_AVISAR`; 12 comprobaciones fallidas): correo a
 *      su dueño con las comprobaciones que puede hacer. Vale para CUALQUIER servidor suyo, también los de terceros, y solo
 *      si tiene activada la casilla de Preferencias. 60 min es la tolerancia con la que el planificador todavía publica lo
 *      pendiente: una caída más corta se arregla sola y avisar sería una falsa alarma (y gastar cuota del Worker de avisos).
 *      Solo se anota `aviso_caida_en` si el correo se ENTREGA (si no, se reintenta). Si el servidor vuelve y se había
 *      avisado → un correo de «ha vuelto» (una sola vez) y se borra la marca.
 *   B. AL TITULAR (a los 30 min, `MINUTOS_ANTES_DE_AVISAR_TITULAR`): solo para servidores de la PLATAFORMA (nunca los de
 *      terceros). Un correo con el recuento (sin nombres ni personas) y la marca propia `aviso_caida_titular_en`, que se
 *      borra cuando el servidor vuelve. Es independiente de la casilla de las personas y de que se les haya avisado.
 *
 * Límite por pasada (`MAX_CORREOS_POR_PASADA`): si cae todo, no se agota la cuota diaria del Worker de avisos; el
 * resto sigue en la pasada siguiente. Los servidores que la persona desconectó o el titular desactivó no se avisan.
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
 * Tiempo seguido sin conexión antes de avisar al dueño (12 comprobaciones de 5 min). Es la misma tolerancia con la que el
 * planificador todavía publica lo que quedó pendiente: si el servidor vuelve antes, no se pierde nada y avisar sería una
 * falsa alarma (cambio del 2026-12-16; antes 30). Es para CUALQUIER servidor de la persona, también los de terceros. El
 * titular recibe aparte el aviso del vigilante externo (latido, 30 min) y aquí solo un recuento de los de la plataforma.
 */
export const MINUTOS_ANTES_DE_AVISAR = 60;
/** Tiempo seguido sin conexión antes de avisar AL TITULAR de un servidor de la plataforma (6 comprobaciones). */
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
  for (const c of caidas) {
    if (c.estado !== "active") continue; // cuenta suspendida o de baja: no se le escribe
    // La persona apagó este correo (Preferencias → Avisos): se da la caída por «ya avisada» sin enviar nada,
    // para no volver a mirarla cada 5 minutos (y para que tampoco salga el «ha vuelto»: ver más abajo).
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
      await anotar(bd, {
        actor: "sistema",
        propietario: c.propietario,
        accion: "servidor.aviso_caida",
        servidor: c.id,
      });
    }
  }

  // 2. Servidores de la PLATAFORMA con ≥ 30 min de caída aún sin avisar al titular: UN correo con el recuento.
  //    Sin nombres ni datos de personas; los de terceros no entran nunca.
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
        // Solo se anota si el correo se entregó (si no, se reintenta en la pasada siguiente).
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
