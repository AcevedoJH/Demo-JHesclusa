/**
 * Buzón de avisos (BE-9 v2, ADR-032): tres rutas. La lógica está en `servidor/avisos/servicio.ts`; aquí solo se
 * atienden las peticiones. Todo es de la persona de la sesión: el aviso de otra persona da `404`.
 *
 * Resumen en lenguaje llano (qué pregunta, qué contesta, por qué existe):
 *   - `GET /notices`            «¿qué avisos tengo?» → la lista de avisos activos (lo más grave primero) y cuántos
 *                                no he visto. Antes de contestar se PONE AL DÍA: crea los nuevos y cierra los que
 *                                ya no se cumplen, así que la lista nunca está desfasada.
 *   - `POST /notices/seen`      «ya he abierto el buzón» → marca todos como vistos (el numerito rojo se apaga).
 *   - `POST /notices/:id/dismiss` «este ya lo sé» → lo oculta mientras la condición siga activa.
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
  // Lo que cambió al ponerse al día se reparte también a las OTRAS pestañas de la persona (tiempo real).
  srv.avisos.emitir(idUsuario, cambios);
  const filas = await listarVisibles(srv.bd, idUsuario);
  return json({
    items: filas.map(aRegistroAviso),
    unseen: filas.filter((f) => f.vistoEn === null).length,
  });
}

/** `POST /notices/seen` → `{ marked: n }` (cuántos pasaron de «sin ver» a «vistos»). */
export async function avisosMarcarVistos(req: Request, srv: Servidor): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  return json({ marked: await marcarVistos(srv.bd, idUsuario) });
}

/** `POST /notices/:id/dismiss` → `204`-equivalente `{ dismissed: true }`; `404` si no existe o no es suyo. */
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
