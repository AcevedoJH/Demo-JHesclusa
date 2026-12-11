/**
 * PURGA REAL de las cuentas que pidieron la baja (BE-14 b2, doc 20 §3.8). Se ejecuta sola cada hora (`arranque.ts`)
 * y borra las cuentas cuya fecha `baja_programada_en` ya pasó.
 *
 * Qué hace con cada cuenta vencida, en este orden:
 *  1. Comprueba de nuevo que se PUEDE borrar: activa, no es el titular, sin avisos y sin suspensión ni bloqueo en su
 *     historial. Si no (por ejemplo, la penalizaron después), no se toca: la cuenta penalizada es intocable.
 *  2. Da de baja sus perfiles en el MCP multiuso. Si el MCP no contesta NO se borra nada (quedarían credenciales y
 *     datos de la persona vivos allí sin dueño): la cuenta sigue y se reintenta en la siguiente pasada.
 *  3. En UNA transacción (con la fila bloqueada) revoca sus declaraciones de confianza y borra la cuenta. El borrado
 *     arrastra en cascada sesiones, servidores, tokens, avisos y ajustes.
 *  4. Cierra las conexiones en vivo y deja un apunte en la auditoría (sin correo ni datos de la persona).
 *
 * Lo que SE CONSERVA a propósito, porque no cuelga de la cuenta por clave foránea (doc 20 §3.8): la declaración de
 * edad, las declaraciones de confianza (revocadas) y el historial de medidas. Se informa en la política de privacidad.
 */
import { registrarError } from "../registro";
import { and, eq, inArray, isNotNull, lte } from "drizzle-orm";
import { anotar } from "../auditoria";
import { medidasCuenta, servidoresMcp, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { revocarDeclaraciones } from "../confianza/sello";
import { poolDe } from "../gateway/traductor";
import type { Servidor } from "../http/contexto";
import { darDeBajaPerfilMultiuso } from "../mcp/servidorMultiuso";

export interface ResultadoPurga {
  /** Cuentas borradas en esta pasada. */
  purgadas: number;
  /** Cuentas vencidas que no se pudieron borrar ahora (MCP sin contestar): se reintentan. */
  pendientes: number;
  /** Cuentas vencidas que NO se borran porque ya no cumplen las condiciones (penalizadas, titular…). */
  omitidas: number;
}

/** ¿Tiene o tuvo una penalización? (la misma regla que la baja y que el disparador de la base de datos). */
async function conPenalizacion(bd: Bd, id: string, avisos: number): Promise<boolean> {
  if (avisos > 0) return true;
  const [h] = await bd
    .select({ id: medidasCuenta.id })
    .from(medidasCuenta)
    .where(and(eq(medidasCuenta.cuenta, id), inArray(medidasCuenta.tipo, ["suspend", "block"])))
    .limit(1);
  return h !== undefined;
}

export async function purgarBajasVencidas(
  srv: Servidor,
  ahora: Date = new Date(),
): Promise<ResultadoPurga> {
  const r: ResultadoPurga = { purgadas: 0, pendientes: 0, omitidas: 0 };
  const vencidas = await srv.bd
    .select()
    .from(user)
    .where(and(isNotNull(user.bajaProgramadaEn), lte(user.bajaProgramadaEn, ahora)));

  for (const u of vencidas) {
    if (
      u.rol === "owner" ||
      u.estado !== "active" ||
      (await conPenalizacion(srv.bd, u.id, u.avisosN))
    ) {
      r.omitidas++;
      continue;
    }
    const suyos = await srv.bd
      .select()
      .from(servidoresMcp)
      .where(eq(servidoresMcp.propietario, u.id));
    try {
      for (const s of suyos) await darDeBajaPerfilMultiuso(srv, s);
    } catch {
      r.pendientes++;
      registrarError({ mensaje: "purga_mcp_sin_respuesta" });
      continue;
    }
    const borrada = await srv.bd.transaction(async (tx) => {
      // Se vuelve a comprobar con la fila bloqueada: si en medio la cancelaron o la penalizaron, no se borra.
      const [f] = await tx.select().from(user).where(eq(user.id, u.id)).for("update");
      if (
        !f ||
        !f.bajaProgramadaEn ||
        f.bajaProgramadaEn > ahora ||
        f.estado !== "active" ||
        f.avisosN > 0 ||
        (await conPenalizacion(tx as unknown as Bd, f.id, f.avisosN))
      )
        return false;
      for (const s of suyos) await revocarDeclaraciones(tx as unknown as Bd, s.id, ahora);
      await tx.delete(user).where(eq(user.id, u.id));
      return true;
    });
    if (!borrada) {
      r.omitidas++;
      continue;
    }
    for (const s of suyos) {
      srv.eventos.pausar(s.id);
      await poolDe(srv).cerrarServidor(s.id);
    }
    await anotar(srv.bd, {
      actor: "sistema",
      propietario: u.id,
      accion: "cuenta.purgar",
      detalles: { servidores: suyos.length },
    });
    r.purgadas++;
  }
  return r;
}
