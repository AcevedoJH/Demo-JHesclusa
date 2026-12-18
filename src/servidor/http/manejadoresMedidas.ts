/**
 * Medidas manuales del titular sobre una cuenta (BE-16 b4; doc 11 §12): suspender, reactivar, bloquear, borrar.
 *
 * Esta capa es la que tiene EFECTOS: decide con el motor puro (`moderacion/transiciones.ts`) y luego guarda,
 * cierra sesiones, corta conexiones, anota la auditoría y el historial. Garantías:
 *  - Solo el titular, con 2FA activado (`autorizar`) y la contraseña confirmada hace poco (`reauth_required`).
 *    La confirmación se GASTA con cada medida: cada una exige volver a escribir la contraseña.
 *  - Todo ocurre dentro de UNA transacción con la fila de la persona BLOQUEADA (`FOR UPDATE`): dos medidas a la vez
 *    sobre la misma cuenta no se pisan (la segunda ve el estado ya cambiado y recibe 409).
 *  - El historial (`medidas_cuenta`, solo añadir) y la auditoría se escriben en esa misma transacción: o queda todo
 *    o no queda nada. Nunca una cuenta suspendida «sin constancia».
 *  - Borrar: primero se da de baja en el MCP lo que la persona tenga allí (si el MCP no contesta, NO se borra nada)
 *    y se guarda ANTES la evidencia mínima (huella del correo, categoría, motivo, fecha).
 */
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { olvidarReautenticacion, reautenticadaReciente } from "../auth/reautenticacion";
import { anotar } from "../auditoria";
import { idiomaElegido } from "../ajustes/idiomaNotificaciones";
import { componerAvisoMedida, type DatosAvisoMedida } from "../correo/avisoMedida";
import { correosBloqueados, medidasCuenta, servidoresMcp, session, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { revocarDeclaraciones } from "../confianza/sello";
import { poolDe } from "../gateway/traductor";
import { darDeBajaPerfilMultiuso } from "../mcp/servidorMultiuso";
import { cadenaLimpia } from "../moderacion/texto";
import { guardarHuellasDePenalizacion } from "../moderacion/evasion";
import { conciliarPausaPersona } from "../moderacion/pausa";
import { huellaCorreo, normalizarCorreo } from "../moderacion/huellaCorreo";
import { decidir, type Aplicada, type Medida, type TipoMedida } from "../moderacion/transiciones";
import { autorizar } from "./manejadoresCola";
import { esCuentaDeAdministracion } from "./manejadoresUsuarios";
import { exigirPermiso } from "./permisosAdmin";
import { ErrorHttp, noEncontrado, validacion } from "./errores";
import { ipDe, json, leerJson, type Parametros, type Servidor } from "./contexto";

const Texto = cadenaLimpia(z.string().max(5000));
const Comunes = {
  explanation: Texto,
  internal_note: cadenaLimpia(z.string().max(2000)).optional(),
};
const Suspender = z.object({ category: z.string().max(50), ...Comunes }).strict();
const Bloquear = z
  .object({ category: z.string().max(50), confirm_email: z.string().max(320), ...Comunes })
  .strict();
const Reactivar = z.object({ outcome: z.enum(["clear", "warn"]), ...Comunes }).strict();
const Borrar = z
  .object({
    category: z.string().max(50),
    confirm_email: z.string().max(320),
    // Las dos casillas de la ventana: han valorado conservar evidencia / denunciar, y entienden que no se deshace.
    evidence_considered: z.literal(true),
    irreversible: z.literal(true),
    internal_note: cadenaLimpia(z.string().max(2000)).optional(),
  })
  .strict();

type Persona = typeof user.$inferSelect;

/**
 * Quién puede aplicar la medida: suspender y reactivar, el titular o un delegado con `users_manage`; bloquear y
 * borrar, SOLO el titular (nunca se delega, ni con permiso). Con contraseña reciente en todos los casos.
 */
async function exigirActor(req: Request, srv: Servidor, tipo: TipoMedida) {
  const a =
    tipo === "suspend" || tipo === "reactivate"
      ? await exigirPermiso(req, srv, "users_manage")
      : await autorizar(req, srv);
  if ((tipo === "block" || tipo === "delete") && a.rol !== "owner")
    throw new ErrorHttp(403, "forbidden");
  // Confirmación de contraseña reciente, y se gasta: una medida por confirmación.
  if (!reautenticadaReciente(a.sesion)) throw new ErrorHttp(403, "reauth_required");
  return a;
}

/** Pasa el cuerpo ya validado por Zod al formato del motor. */
function aMedida(tipo: TipoMedida, c: Record<string, unknown>): Medida {
  const nota = typeof c.internal_note === "string" ? c.internal_note : undefined;
  switch (tipo) {
    case "suspend":
    case "block":
      return { tipo, categoria: c.category as string, explicacion: c.explanation as string, nota };
    case "reactivate":
      return {
        tipo,
        resultado: c.outcome as "clear" | "warn",
        explicacion: c.explanation as string,
        nota,
      };
    case "delete":
      return { tipo, categoria: c.category as string, nota };
  }
}

const decidirSobre = (persona: Persona, idActor: string, medida: Medida, ahora: Date) =>
  decidir(
    {
      rol: persona.rol,
      estado: persona.estado as "active" | "suspended" | "blocked",
      avisosN: persona.avisosN,
      ultimoAvisoEn: persona.ultimoAvisoEn,
      suspendidoEn: persona.suspendidoEn,
      esUnoMismo: persona.id === idActor,
    },
    medida,
    ahora,
  );

/** Convierte un rechazo del motor en el error HTTP que verá la interfaz. */
function errorDe(d: {
  estado: number;
  codigo: string;
  errores?: { field: string; code: string }[];
}) {
  return d.estado === 422 ? validacion(d.errores ?? []) : new ErrorHttp(d.estado, d.codigo);
}

/** Medidas que, en este paso, cortan lo que la persona tiene abierto: sus sesiones y las conexiones a sus servidores. */
async function cortarAccesos(srv: Servidor, idPersona: string): Promise<void> {
  await srv.bd.delete(session).where(eq(session.userId, idPersona));
  const suyos = await srv.bd
    .select({ id: servidoresMcp.id })
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, idPersona));
  for (const s of suyos) {
    srv.eventos.pausar(s.id);
    await poolDe(srv).cerrarServidor(s.id);
  }
}

async function aplicar(
  req: Request,
  srv: Servidor,
  p: Parametros,
  tipo: TipoMedida,
  esquema: z.ZodType<Record<string, unknown>>,
): Promise<Response> {
  const a = await exigirActor(req, srv, tipo);
  const cuerpo = await leerJson(req, esquema);
  const id = p.id ?? "";
  if (id.length < 1 || id.length > 200) throw noEncontrado();
  const medida = aMedida(tipo, cuerpo);
  const ahora = new Date();

  // 1) Lectura previa (sin bloquear): 404, confirmación del correo y, si borra, la baja de lo que tenga en el MCP.
  const [previa] = await srv.bd.select().from(user).where(eq(user.id, id));
  if (!previa) throw noEncontrado();
  // Un delegado no toca a otros administradores ni al titular (solo el titular puede).
  if (a.rol !== "owner" && (await esCuentaDeAdministracion(srv.bd, previa)))
    throw new ErrorHttp(403, "forbidden");
  const previaDecision = decidirSobre(previa, a.idUsuario, medida, ahora);
  if (!previaDecision.ok) throw errorDe(previaDecision);
  if (tipo === "block" || tipo === "delete") {
    // Doble confirmación (doc 11 §12): hay que escribir el correo exacto de la cuenta.
    if (normalizarCorreo(String(cuerpo.confirm_email)) !== normalizarCorreo(previa.email))
      throw validacion([{ field: "confirm_email", code: "mismatch" }]);
  }
  const suyos =
    tipo === "delete"
      ? await srv.bd.select().from(servidoresMcp).where(eq(servidoresMcp.propietario, id))
      : [];
  // Primero el MCP: si no contesta, 502 y NO se borra nada (quedarían credenciales y datos vivos allí sin dueño).
  for (const s of suyos) await darDeBajaPerfilMultiuso(srv, s);

  // 2) Todo lo demás, en una transacción con la fila bloqueada.
  const huella = huellaCorreo(srv.claveSello, previa.email);
  let decision: Aplicada | null = null;
  let idMedida = "";
  await srv.bd.transaction(async (tx) => {
    // Única puerta que puede tocar una cuenta no activa (trigger 0018: `cuenta_no_activa_intocable`).
    await tx.execute(sql`select set_config('jah.moderacion', 'on', true)`);
    const [persona] = await tx.select().from(user).where(eq(user.id, id)).for("update");
    if (!persona) throw noEncontrado();
    if (a.rol !== "owner" && (await esCuentaDeAdministracion(tx as unknown as Bd, persona)))
      throw new ErrorHttp(403, "forbidden");
    // Se vuelve a decidir con la fila ya bloqueada: si otra medida llegó antes, aquí se ve su efecto (409).
    const d = decidirSobre(persona, a.idUsuario, medida, ahora);
    if (!d.ok) throw errorDe(d);
    decision = d;
    const [fila] = await tx
      .insert(medidasCuenta)
      .values({
        cuenta: persona.id,
        huellaCorreo: huella,
        tipo,
        categoria: d.categoria,
        explicacion: "explanation" in cuerpo ? String(cuerpo.explanation).trim() : null,
        notaInterna:
          typeof cuerpo.internal_note === "string" ? cuerpo.internal_note.trim() || null : null,
        estadoAnterior: d.estadoAnterior,
        estadoNuevo: d.estadoNuevo,
        avisosN: d.avisosN,
        actor: a.idUsuario,
        creadaEn: ahora,
      })
      .returning({ id: medidasCuenta.id });
    idMedida = fila.id;
    // Huellas de sus IP, ANTES de que el borrado se lleve las sesiones: sirven para avisar si vuelve con otra cuenta.
    if (tipo !== "reactivate")
      await guardarHuellasDePenalizacion(
        tx as unknown as Bd,
        srv.claveSello,
        persona.id,
        idMedida,
        ahora,
      );
    if (tipo === "delete") {
      for (const s of suyos) await revocarDeclaraciones(tx as unknown as Bd, s.id, ahora);
      // La huella ANTES de borrar: es lo que evita el re-registro inmediato de quien fue expulsado.
      await tx
        .insert(correosBloqueados)
        .values({ huella, categoria: d.categoria ?? "other", creadoEn: ahora })
        .onConflictDoNothing();
      await tx.delete(user).where(eq(user.id, persona.id)); // en cascada: sesiones, servidores, tokens, avisos…
    } else {
      // Bloqueo: sus servidores de TERCEROS quedan desactivados (nada de ellos entra en nuestro sistema). No se
      // reactivan solos si la cuenta vuelve: el titular los rehabilita a mano, uno a uno.
      if (tipo === "block")
        await tx
          .update(servidoresMcp)
          .set({ desactivadoPorTitular: true })
          .where(
            and(eq(servidoresMcp.propietario, persona.id), eq(servidoresMcp.origen, "external")),
          );
      await tx
        .update(user)
        .set({
          estado: d.estadoNuevo ?? persona.estado,
          suspendidoEn: d.suspendidoEn,
          avisosN: d.avisosN,
          ultimoAvisoEn: d.ultimoAvisoEn,
          // Una suspensión o un bloqueo cancelan cualquier baja que la persona hubiera pedido (doc 11 §12.4).
          ...(tipo === "suspend" || tipo === "block" ? { bajaProgramadaEn: null } : {}),
        })
        .where(and(eq(user.id, persona.id), eq(user.estado, persona.estado)));
    }
    await anotar(tx as unknown as Bd, {
      actor: a.idUsuario,
      propietario: persona.id,
      accion: `cuenta.${{ suspend: "suspender", reactivate: "reactivar", block: "bloquear", delete: "borrar" }[tipo]}`,
      referencia: idMedida,
      // Solo metadatos: ni la explicación ni la nota (están en `medidas_cuenta`), y NUNCA el correo.
      detalles: {
        categoria: d.categoria,
        de: d.estadoAnterior,
        a: d.estadoNuevo,
        avisos: d.avisosN,
      },
      ip: ipDe(req),
    });
  });
  const d = decision as Aplicada | null;
  if (!d) throw new ErrorHttp(500, "internal_error");

  // 3) La confirmación de contraseña se gasta, y se cortan los accesos de la persona.
  olvidarReautenticacion(a.sesion);
  // Pausa en el MCP multiuso: la medida vale aunque no conteste; lo pendiente se reintenta cada pocos minutos.
  let pausa: { pausados: number; reanudados: number; pendientes: number } | null = null;
  if (tipo !== "delete") pausa = await conciliarPausaPersona(srv, id, ahora);
  if (pausa && pausa.pendientes > 0)
    await anotar(srv.bd, {
      actor: "sistema",
      propietario: id,
      accion: "cuenta.pausa_pendiente",
      referencia: idMedida,
      detalles: { servidores: pausa.pendientes },
      ip: ipDe(req),
    });
  if (tipo === "suspend" || tipo === "block") await cortarAccesos(srv, id);
  else if (tipo === "delete") {
    for (const s of suyos) {
      srv.eventos.pausar(s.id);
      await poolDe(srv).cerrarServidor(s.id);
    }
  }
  if (tipo === "delete") return json({ id, deleted: true, measure_id: idMedida });
  // Aviso por correo a la persona (DSA art. 17). La medida vale igual si no sale: lo dice `notified`.
  const notified = await avisarPorCorreo(srv, previa.email, id, idMedida, {
    tipo,
    categoria: d.categoria,
    explicacion: "explanation" in cuerpo ? String(cuerpo.explanation).trim() : null,
    avisosN: d.avisosN,
    urlPanel: srv.origenPanel.replace(/\/+$/, ""),
  });
  return json({
    notified,
    id,
    status: d.estadoNuevo,
    warnings: d.avisosN,
    measure_id: idMedida,
    // Perfiles multiuso que el MCP aún no confirmó (0 = todo en orden); se reintentan solos.
    servers_pending: pausa?.pendientes ?? 0,
  });
}

/**
 * Intenta el correo de aviso de la medida y deja constancia SIN texto ni correo: solo si salió o no.
 * Un fallo (o no tener proveedor) nunca deshace la medida.
 */
async function avisarPorCorreo(
  srv: Servidor,
  correo: string,
  idPersona: string,
  idMedida: string,
  datos: DatosAvisoMedida,
): Promise<boolean> {
  let entregado = false;
  try {
    const { asunto, texto } = componerAvisoMedida(datos, await idiomaElegido(srv.bd, idPersona));
    entregado = (await srv.correo.enviar({ para: correo, asunto, texto, tipo: "moderation" }))
      .entregado;
  } catch {
    entregado = false;
  }
  await anotar(srv.bd, {
    actor: "sistema",
    propietario: idPersona,
    accion: "cuenta.aviso_medida",
    referencia: idMedida,
    detalles: { tipo: datos.tipo, entregado },
  });
  return entregado;
}

/** `POST /admin/users/:id/suspend`: suspensión INDEFINIDA, hasta que el titular la levante. */
export const cuentaSuspender = (req: Request, srv: Servidor, p: Parametros) =>
  aplicar(req, srv, p, "suspend", Suspender);
/** `POST /admin/users/:id/reactivate`: la cuenta vuelve a estar activa, con o sin aviso. */
export const cuentaReactivar = (req: Request, srv: Servidor, p: Parametros) =>
  aplicar(req, srv, p, "reactivate", Reactivar);
/** `POST /admin/users/:id/block`: bloqueo (tras suspender, o directo si la infracción es crítica). */
export const cuentaBloquear = (req: Request, srv: Servidor, p: Parametros) =>
  aplicar(req, srv, p, "block", Bloquear);
/** `POST /admin/users/:id/delete`: borra una cuenta ya bloqueada (acción irreversible). */
export const cuentaBorrar = (req: Request, srv: Servidor, p: Parametros) =>
  aplicar(req, srv, p, "delete", Borrar);
