/**
 * `PUT /admin/users/:id/admin-role`: the OWNER grants, changes or removes delegated administration permissions for a person who
 * already has an account.
 *
 * Rules (all on the server): only the owner, with 2FA and a recent password (which is spent); the owner is not touched
 * (`owner_immutable`); the person must have an active account and 2FA enabled to receive permissions; at least one
 * permission; future expiry (or none). Changing = revoking what stands and creating another grant (the table is
 * append-only). Each change is recorded in the audit trail (who, to whom, permissions, expiry, IP) and the person receives an email.
 */
import { tieneDosFactoresFuertes } from "../auth/dosFactoresCorreo";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  concederPermisos,
  concesionesVigentes,
  PERMISOS_ADMIN,
  resumenesVigentes,
  revocarPermisos,
} from "../admin/permisos";
import { anotar } from "../auditoria";
import { olvidarReautenticacion, reautenticadaReciente } from "../auth/reautenticacion";
import { user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { mensajeRolAdmin } from "../correo/mensajeRolAdmin";
import {
  exigirMutacion,
  idiomaParaCorreo,
  ipDe,
  json,
  leerJson,
  type Parametros,
  type Servidor,
} from "./contexto";
import { ErrorHttp, noEncontrado, validacion } from "./errores";
import { autorizar } from "./manejadoresCola";
import { columnas, resumen } from "./manejadoresUsuarios";

const Cuerpo = z
  .object({
    role: z.enum(["user", "admin"]),
    permissions: z.array(z.enum(PERMISOS_ADMIN)).max(PERMISOS_ADMIN.length).default([]),
    /** Exact moment they expire (ISO with zone, e.g. `2026-12-18T15:30:00.000Z`); `null` = no expiry. */
    expires_at: z.string().datetime({ offset: true }).nullable().default(null),
    note: z.string().trim().max(200).default(""),
  })
  .strict();

export async function rolAdminCambiar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  exigirMutacion(req, srv);
  const a = await autorizar(req, srv);
  if (a.rol !== "owner") throw new ErrorHttp(403, "forbidden");
  const id = p.id ?? "";
  if (id.length < 1 || id.length > 200) throw noEncontrado();
  const c = await leerJson(req, Cuerpo);

  const permisos = [...new Set(c.permissions)];
  let caducaEn: Date | null = null;
  if (c.role === "admin") {
    if (permisos.length === 0) throw validacion([{ field: "permissions", code: "too_small" }]);
    if (c.expires_at !== null) {
      caducaEn = new Date(c.expires_at);
      if (Number.isNaN(caducaEn.getTime()) || caducaEn.getTime() <= Date.now())
        throw validacion([{ field: "expires_at", code: "invalid_date" }]);
    }
  } else if (permisos.length > 0 || c.expires_at !== null) {
    throw validacion([{ field: "permissions", code: "too_big" }]);
  }
  // Recent password confirmation (spent when the change is applied).
  if (!reautenticadaReciente(a.sesion)) throw new ErrorHttp(403, "reauth_required");

  const ahora = new Date();
  const resultado = await srv.bd.transaction(async (tx) => {
    const [persona] = await tx.select().from(user).where(eq(user.id, id)).for("update");
    if (!persona) throw noEncontrado();
    if (persona.rol === "owner") throw new ErrorHttp(403, "owner_immutable");
    const bd = tx as unknown as Bd;
    if (c.role === "admin") {
      if (persona.estado !== "active") throw new ErrorHttp(409, "invalid_state");
      if (!(await tieneDosFactoresFuertes(bd, id))) throw new ErrorHttp(409, "two_factor_missing");
      await concederPermisos(bd, {
        userId: id,
        permisos,
        por: a.idUsuario,
        caducaEn,
        nota: c.note || null,
        ahora,
      });
    } else {
      const habia = (await concesionesVigentes(bd, id, ahora)).length > 0;
      if (habia) await revocarPermisos(bd, id, a.idUsuario, ahora);
      else return { persona, cambio: false };
    }
    await anotar(bd, {
      actor: a.idUsuario,
      propietario: id,
      accion: c.role === "admin" ? "admin.conceder" : "admin.revocar",
      // Metadata only: permissions and expiry (never the note, never the email).
      detalles: { permisos, caduca: caducaEn?.toISOString() ?? null },
      ip: ipDe(req),
    });
    return { persona, cambio: true };
  });

  if (resultado.cambio) {
    olvidarReautenticacion(a.sesion);
    try {
      await srv.correo.enviar(
        mensajeRolAdmin({
          para: resultado.persona.email,
          permisos: c.role === "admin" ? permisos : null,
          caducaEn,
          idioma: await idiomaParaCorreo(srv, req, resultado.persona.id),
          origen: srv.origenPanel,
        }),
      );
    } catch {
      // An email failure does not undo the permission (the person will see it on signing in).
    }
  }
  // Returns the person as the Users list shows them (same shape as `GET /admin/users`).
  const [u] = await srv.bd.select(columnas).from(user).where(eq(user.id, id));
  const vigentes = await resumenesVigentes(srv.bd, [id]);
  return json(resumen(u!, vigentes.get(id)));
}
