/**
 * Notice inbox: three routes. The logic is in `servidor/avisos/servicio.ts`; here the requests are only
 * handled. Everything belongs to the signed-in person: another person's notice gives `404`.
 *
 * Plain-language summary (what it asks, what it answers, why it exists):
 *   - `GET /notices`            "what notices do I have?" → the list of active notices (most serious first) and how many
 *                                I have not seen. Before answering it is BROUGHT UP TO DATE: it creates the new ones and closes those
 *                                no longer true, so the list is never stale.
 *   - `POST /notices/seen`      "I have opened the inbox" → marks all as seen (the red badge goes off).
 *   - `POST /notices/:id/dismiss` "I already know this one" → hides it while the condition stays active.
 */
import { z } from "zod";
import {
  aRegistroAviso,
  descartar,
  leerCondiciones,
  listarVisibles,
  marcarVistos,
  sincronizar,
} from "../avisos/servicio";
import { exigirSesion, json, type Parametros, type Servidor } from "./contexto";
import { noEncontrado } from "./errores";

const Id = z.string().uuid();

/** `GET /notices` → `{ items: [...], unseen: n }`. */
export async function avisosListar(req: Request, srv: Servidor): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  const cambios = await sincronizar(srv.bd, idUsuario, await leerCondiciones(srv, idUsuario));
  // What changed when bringing up to date is also distributed to the person's OTHER tabs (real time).
  srv.avisos.emitir(idUsuario, cambios);
  const filas = await listarVisibles(srv.bd, idUsuario);
  return json({
    items: filas.map(aRegistroAviso),
    unseen: filas.filter((f) => f.vistoEn === null).length,
  });
}

/** `POST /notices/seen` → `{ marked: n }` (how many went from "unseen" to "seen"). */
export async function avisosMarcarVistos(req: Request, srv: Servidor): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  return json({ marked: await marcarVistos(srv.bd, idUsuario) });
}

/** `POST /notices/:id/dismiss` → `204`-equivalent `{ dismissed: true }`; `404` if it does not exist or is not theirs. */
export async function avisoDescartar(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  const id = Id.safeParse(p.id ?? "");
  if (!id.success) throw noEncontrado();
  if (!(await descartar(srv.bd, idUsuario, id.data))) throw noEncontrado();
  return json({ dismissed: true });
}
