/**
 * Manual measures by the owner on an account: suspend, reactivate, block, delete.
 *
 * This layer is the one with EFFECTS: it decides with the pure engine (`moderacion/transiciones.ts`) and then stores,
 * closes sessions, cuts connections, records the audit trail and the history. Guarantees:
 *  - Owner only, with 2FA enabled (`autorizar`) and the password confirmed recently (`reauth_required`).
 *    The confirmation is SPENT with each measure: each one requires typing the password again.
 *  - Everything happens inside ONE transaction with the person's row LOCKED (`FOR UPDATE`): two measures at once
 *    on the same account do not trample each other (the second sees the changed state and gets 409).
 *  - The history (`medidas_cuenta`, append-only) and the audit trail are written in that same transaction: either all remains
 *    or nothing does. Never a suspended account "without a record".
 *  - Deleting: first what the person has in the MCP is deregistered (if the MCP does not answer, NOTHING is deleted)
 *    and the minimum evidence (email fingerprint, category, reason, date) is stored BEFORE.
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
    // The window's two checkboxes: they considered keeping evidence / reporting, and understand it cannot be undone.
    evidence_considered: z.literal(true),
    irreversible: z.literal(true),
    internal_note: cadenaLimpia(z.string().max(2000)).optional(),
  })
  .strict();

type Persona = typeof user.$inferSelect;

/**
 * Who may apply the measure: suspend and reactivate, the owner or a delegate with `users_manage`; block and
 * delete, ONLY the owner (never delegated, not even with a permission). With a recent password in all cases.
 */
async function exigirActor(req: Request, srv: Servidor, tipo: TipoMedida) {
  const a =
    tipo === "suspend" || tipo === "reactivate"
      ? await exigirPermiso(req, srv, "users_manage")
      : await autorizar(req, srv);
  if ((tipo === "block" || tipo === "delete") && a.rol !== "owner")
    throw new ErrorHttp(403, "forbidden");
  // Recent password confirmation, and it is spent: one measure per confirmation.
  if (!reautenticadaReciente(a.sesion)) throw new ErrorHttp(403, "reauth_required");
  return a;
}

/** Turns the body already validated by Zod into the engine's format. */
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

/** Turns an engine rejection into the HTTP error the interface will see. */
function errorDe(d: {
  estado: number;
  codigo: string;
  errores?: { field: string; code: string }[];
}) {
  return d.estado === 422 ? validacion(d.errores ?? []) : new ErrorHttp(d.estado, d.codigo);
}

/** Measures that, at this step, cut what the person has open: their sessions and connections to their servers. */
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

  // 1) Prior read (no locking): 404, email confirmation and, if deleting, deregistration of whatever they have in the MCP.
  const [previa] = await srv.bd.select().from(user).where(eq(user.id, id));
  if (!previa) throw noEncontrado();
  // A delegate does not touch other administrators nor the owner (only the owner can).
  if (a.rol !== "owner" && (await esCuentaDeAdministracion(srv.bd, previa)))
    throw new ErrorHttp(403, "forbidden");
  const previaDecision = decidirSobre(previa, a.idUsuario, medida, ahora);
  if (!previaDecision.ok) throw errorDe(previaDecision);
  if (tipo === "block" || tipo === "delete") {
    // Double confirmation: the exact email of the account must be typed.
    if (normalizarCorreo(String(cuerpo.confirm_email)) !== normalizarCorreo(previa.email))
      throw validacion([{ field: "confirm_email", code: "mismatch" }]);
  }
  const suyos =
    tipo === "delete"
      ? await srv.bd.select().from(servidoresMcp).where(eq(servidoresMcp.propietario, id))
      : [];
  // MCP first: if it does not answer, 502 and NOTHING is deleted (credentials and data would be left alive there with no owner).
  for (const s of suyos) await darDeBajaPerfilMultiuso(srv, s);

  // 2) Everything else, in a transaction with the row locked.
  const huella = huellaCorreo(srv.claveSello, previa.email);
  let decision: Aplicada | null = null;
  let idMedida = "";
  await srv.bd.transaction(async (tx) => {
    // The only door that can touch a non-active account (trigger: `cuenta_no_activa_intocable`).
    await tx.execute(sql`select set_config('jah.moderacion', 'on', true)`);
    const [persona] = await tx.select().from(user).where(eq(user.id, id)).for("update");
    if (!persona) throw noEncontrado();
    if (a.rol !== "owner" && (await esCuentaDeAdministracion(tx as unknown as Bd, persona)))
      throw new ErrorHttp(403, "forbidden");
    // Decided again with the row already locked: if another measure arrived first, its effect is seen here (409).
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
    // Fingerprints of their IPs, BEFORE the deletion takes the sessions away: they serve to warn if the person returns with another account.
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
      // The fingerprint BEFORE deleting: it is what prevents immediate re-registration of whoever was expelled.
      await tx
        .insert(correosBloqueados)
        .values({ huella, categoria: d.categoria ?? "other", creadoEn: ahora })
        .onConflictDoNothing();
      await tx.delete(user).where(eq(user.id, persona.id)); // in cascade: sessions, servers, tokens, notices…
    } else {
      // Block: their THIRD-PARTY servers are disabled (nothing from them enters our system). They are not
      // re-enabled by themselves if the account returns: the owner re-enables them by hand, one by one.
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
          // A suspension or a block cancels any deletion the person had requested.
          ...(tipo === "suspend" || tipo === "block" ? { bajaProgramadaEn: null } : {}),
        })
        .where(and(eq(user.id, persona.id), eq(user.estado, persona.estado)));
    }
    await anotar(tx as unknown as Bd, {
      actor: a.idUsuario,
      propietario: persona.id,
      accion: `cuenta.${{ suspend: "suspender", reactivate: "reactivar", block: "bloquear", delete: "borrar" }[tipo]}`,
      referencia: idMedida,
      // Metadata only: neither the explanation nor the note (they are in `medidas_cuenta`), and NEVER the email.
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

  // 3) The password confirmation is spent, and the person's accesses are cut.
  olvidarReautenticacion(a.sesion);
  // Pause in the multipurpose MCP: the measure holds even if it does not answer; what is pending is retried every few minutes.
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
  // Email notice to the person (DSA art. 17). The measure holds anyway if it does not go out: `notified` says so.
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
    // Multipurpose profiles the MCP has not yet confirmed (0 = all in order); they are retried automatically.
    servers_pending: pausa?.pendientes ?? 0,
  });
}

/**
 * Tries the measure's notice email and records WITHOUT text or email: only whether it went out or not.
 * A failure (or having no provider) never undoes the measure.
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

/** `POST /admin/users/:id/suspend`: INDEFINITE suspension, until the owner lifts it. */
export const cuentaSuspender = (req: Request, srv: Servidor, p: Parametros) =>
  aplicar(req, srv, p, "suspend", Suspender);
/** `POST /admin/users/:id/reactivate`: the account becomes active again, with or without notice. */
export const cuentaReactivar = (req: Request, srv: Servidor, p: Parametros) =>
  aplicar(req, srv, p, "reactivate", Reactivar);
/** `POST /admin/users/:id/block`: block (after suspending, or directly if the breach is critical). */
export const cuentaBloquear = (req: Request, srv: Servidor, p: Parametros) =>
  aplicar(req, srv, p, "block", Bloquear);
/** `POST /admin/users/:id/delete`: deletes an already blocked account (irreversible action). */
export const cuentaBorrar = (req: Request, srv: Servidor, p: Parametros) =>
  aplicar(req, srv, p, "delete", Borrar);
