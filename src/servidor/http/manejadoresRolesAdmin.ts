/**
 * `PUT /admin/users/:id/admin-role` (BE-13, doc 20 §3.10): el TITULAR da, cambia o quita permisos de administración
 * delegada a una persona que ya tiene cuenta.
 *
 * Reglas (todas en el servidor): solo el titular, con 2FA y contraseña reciente (que se gasta); el titular no se toca
 * (`owner_immutable`); la persona debe tener la cuenta activa y el 2FA activado para recibir permisos; al menos un
 * permiso; caducidad futura (o ninguna). Cambiar = revocar lo vigente y crear otra concesión (la tabla es de solo
 * añadir). Cada cambio queda en la auditoría (quién, a quién, permisos, caducidad, IP) y la persona recibe un correo.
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
    /** Último día de validez (inclusive), `YYYY-MM-DD`; `null` = sin caducidad. */
    expires_on: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .default(null),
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
    if (c.expires_on !== null) {
      caducaEn = new Date(`${c.expires_on}T23:59:59.999Z`);
      if (Number.isNaN(caducaEn.getTime()) || caducaEn.getTime() <= Date.now())
        throw validacion([{ field: "expires_on", code: "invalid_date" }]);
    }
  } else if (permisos.length > 0 || c.expires_on !== null) {
    throw validacion([{ field: "permissions", code: "too_big" }]);
  }
  // Confirmación de contraseña reciente (se gasta al aplicar el cambio).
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
      // Solo metadatos: permisos y caducidad (nunca la nota, nunca el correo).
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
      // Un fallo del correo no deshace el permiso (la persona lo verá al entrar).
    }
  }
  // Devuelve a la persona tal y como la ve el listado de Usuarios (misma forma que `GET /admin/users`).
  const [u] = await srv.bd.select(columnas).from(user).where(eq(user.id, id));
  const vigentes = await resumenesVigentes(srv.bd, [id]);
  return json(resumen(u!, vigentes.get(id)));
}
