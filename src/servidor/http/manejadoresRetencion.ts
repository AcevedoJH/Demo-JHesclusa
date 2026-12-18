/**
 * Marking a measure to KEEP IT: evidence of a possible crime or request that must not be purged at 12 months. Owner only (with 2FA). The reason comes from a closed list; only `other` asks for a note.
 *   - `PUT /admin/measures/:id/retention`    {reason, note?} → 204 (mark or change the reason)
 *   - `DELETE /admin/measures/:id/retention` → 204 (release it: goes back to the normal period)
 */
import { z } from "zod";
import { conservarMedida, MOTIVOS_CONSERVACION, soltarMedida } from "../moderacion/retencion";
import { cadenaLimpia } from "../moderacion/texto";
import { autorizar } from "./manejadoresCola";
import { ErrorHttp, noEncontrado, validacion } from "./errores";
import { exigirMutacion, leerJson, sinContenido, type Parametros, type Servidor } from "./contexto";

const Cuerpo = z
  .object({
    reason: z.enum(MOTIVOS_CONSERVACION),
    note: cadenaLimpia(z.string().max(500)).optional(),
  })
  .strict();

async function titular(req: Request, srv: Servidor) {
  exigirMutacion(req, srv);
  const a = await autorizar(req, srv);
  if (a.rol !== "owner") throw new ErrorHttp(403, "forbidden");
  return a;
}

const idValido = (p: Parametros) => {
  const id = p.id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw noEncontrado();
  return id;
};

export async function medidaConservar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await titular(req, srv);
  const id = idValido(p);
  const c = await leerJson(req, Cuerpo);
  const nota = c.note?.trim() ?? "";
  if (c.reason === "other" && nota.length < 5)
    throw validacion([{ field: "note", code: "required" }]);
  if (!(await conservarMedida(srv, id, a.idUsuario, c.reason, nota || null))) throw noEncontrado();
  return sinContenido();
}

export async function medidaSoltar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const a = await titular(req, srv);
  if (!(await soltarMedida(srv, idValido(p), a.idUsuario))) throw noEncontrado();
  return sinContenido();
}
