/**
 * Módulos de un servidor multiuso (F6 · 6.4, doc 37 §5): lo que la persona activa y configura en su servidor.
 *   - `GET    /servers/:sid/modules[?lang=es|en]`  catálogo de módulos (campos, herramientas) + lo ya configurado.
 *   - `PUT    /servers/:sid/modules/:mid`          `{ fields }`: activa o actualiza un módulo.
 *   - `DELETE /servers/:sid/modules/:mid`          desactiva el módulo y borra sus credenciales en el MCP.
 *
 * El panel es solo un CANAL: valida la forma, reenvía al MCP (que valida de verdad y cifra) y devuelve el resultado.
 * LOS SECRETOS NUNCA VUELVEN: de cada campo secreto solo se dice `stored: true`; para cambiarlo se envía uno nuevo
 * y para conservarlo simplemente no se envía. Ni el panel ni su log guardan los valores (la auditoría lleva los
 * NOMBRES de los campos tocados, nunca sus valores).
 */
import { eq } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { servidoresMcp } from "../bd/esquema";
import { clienteDelServicio, obtenerServicioMcpPorId } from "../mcp/servicioMcp";
import { CATEGORIA_POR_MODULO, TIPO_MULTIUSO } from "../mcp/servidorMultiuso";
import type { ClienteMultiuso, Idioma, ModuloCatalogo } from "../mcp/clienteMultiuso";
import { exigirSesion, ipDe, json, leerJson, type Parametros, type Servidor } from "./contexto";
import { ErrorHttp, noEncontrado } from "./errores";
import { limitarLlamadasAlServidor } from "./limiteUpstream";
import { servidorDeLaPersona } from "./manejadoresServidores";

type FilaServidor = typeof servidoresMcp.$inferSelect;

/** Idioma de los textos del catálogo: `?lang=` si es válido; si no, el de `Accept-Language`; si no, español. */
function idiomaDe(req: Request): Idioma {
  const q = new URL(req.url).searchParams.get("lang");
  if (q === "es" || q === "en") return q;
  return (req.headers.get("accept-language") ?? "").toLowerCase().startsWith("en") ? "en" : "es";
}

/** El servidor multiuso de la persona, listo para hablar con su perfil del MCP; si no, 404 (o 409 si está desconectado). */
async function servidorMultiuso(
  srv: Servidor,
  idUsuario: string,
  sid: string,
): Promise<{ fila: FilaServidor; cliente: ClienteMultiuso; perfil: string }> {
  const fila = await servidorDeLaPersona(srv, idUsuario, sid);
  if (fila.tipo !== TIPO_MULTIUSO || !fila.servicioId || !fila.perfilMcp) throw noEncontrado();
  if (!fila.conectado) throw new ErrorHttp(409, "server_disconnected");
  const servicio = await obtenerServicioMcpPorId(srv.bd, fila.servicioId);
  if (!servicio) throw new ErrorHttp(503, "service_unavailable");
  return {
    fila,
    cliente: clienteDelServicio(srv.boveda, servicio, srv.fetchMcp),
    perfil: fila.perfilMcp,
  };
}

/** Un módulo tal y como lo ve el navegador: esquema + configuración no secreta + qué secretos hay guardados. */
function moduloAApi(
  m: ModuloCatalogo,
  activo:
    { config: Record<string, unknown>; secrets: Record<string, { stored: true }> } | undefined,
) {
  return {
    id: m.id,
    name: m.name,
    description: m.description,
    enabled: activo !== undefined,
    tools: m.tools,
    fields: m.fields.map((c) => ({
      name: c.name,
      type: c.type,
      secret: c.secret,
      required: c.required,
      max: c.max,
      label: c.label,
      allowed_host: c.allowed_host,
      // Un secreto nunca lleva valor: solo si ya hay uno guardado.
      ...(c.secret
        ? { stored: activo?.secrets[c.name]?.stored === true }
        : { value: activo?.config[c.name] ?? null }),
    })),
  };
}

export async function modulosListar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  limitarLlamadasAlServidor(srv, idUsuario);
  const { cliente, perfil } = await servidorMultiuso(srv, idUsuario, p.sid ?? "");
  const [catalogo, activos] = await Promise.all([
    cliente.catalogo(perfil, idiomaDe(req)),
    cliente.modulosActivos(perfil),
  ]);
  const porId = new Map(activos.map((a) => [a.id, a]));
  return json({ modules: catalogo.map((m) => moduloAApi(m, porId.get(m.id))) });
}

// Valores sencillos y pocos campos: lo demás lo valida el MCP con el esquema del módulo.
const Guardar = z
  .object({
    fields: z.record(
      z.string().regex(/^[a-z][a-z0-9_]{0,40}$/),
      z.union([z.string().max(5000), z.number(), z.boolean()]),
    ),
  })
  .strict()
  .refine((c) => Object.keys(c.fields).length <= 20);

export async function moduloGuardar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  limitarLlamadasAlServidor(srv, idUsuario);
  const { fila, cliente, perfil } = await servidorMultiuso(srv, idUsuario, p.sid ?? "");
  const cuerpo = await leerJson(req, Guardar);
  const idioma = idiomaDe(req);
  const modulo = p.mid ?? "";
  // 422 con el campo y el motivo (nunca el valor) si no es válido; 404 si el módulo no existe.
  await cliente.guardarModulo(perfil, modulo, cuerpo.fields, idioma);
  const [catalogo, activos] = await Promise.all([
    cliente.catalogo(perfil, idioma),
    cliente.modulosActivos(perfil),
  ]);
  const m = catalogo.find((x) => x.id === modulo);
  if (!m) throw noEncontrado();
  // La sección del menú sigue al primer módulo: un servidor «otros» pasa a la categoría de su módulo.
  const categoria = CATEGORIA_POR_MODULO[modulo];
  if (categoria && fila.categoria === "otros" && categoria !== "otros") {
    await srv.bd.update(servidoresMcp).set({ categoria }).where(eq(servidoresMcp.id, fila.id));
  }
  await anotar(srv.bd, {
    actor: idUsuario,
    propietario: idUsuario,
    accion: "servidor.modulo_guardar",
    servidor: fila.id,
    // Solo los NOMBRES de los campos: nunca sus valores.
    detalles: { modulo, campos: Object.keys(cuerpo.fields).sort() },
    ip: ipDe(req),
  });
  return json(
    moduloAApi(
      m,
      activos.find((a) => a.id === modulo),
    ),
  );
}

export async function moduloQuitar(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  limitarLlamadasAlServidor(srv, idUsuario);
  const { fila, cliente, perfil } = await servidorMultiuso(srv, idUsuario, p.sid ?? "");
  const modulo = p.mid ?? "";
  await cliente.quitarModulo(perfil, modulo);
  await anotar(srv.bd, {
    actor: idUsuario,
    propietario: idUsuario,
    accion: "servidor.modulo_quitar",
    servidor: fila.id,
    detalles: { modulo },
    ip: ipDe(req),
  });
  return json({ deleted: true });
}
