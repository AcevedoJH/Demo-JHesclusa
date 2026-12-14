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
import { activarAlertaToken } from "../ajustes/preferencias";
import { servidoresMcp } from "../bd/esquema";
import { CATEGORIA_POR_MODULO, clienteDeMultiuso, TIPO_MULTIUSO } from "../mcp/servidorMultiuso";
import type { ClienteMultiuso, ModuloCatalogo } from "../mcp/clienteMultiuso";
import {
  exigirSesion,
  idiomaDe,
  ipDe,
  json,
  leerJson,
  type Parametros,
  type Servidor,
} from "./contexto";
import { ErrorHttp, noEncontrado, validacion } from "./errores";
import { limitarLlamadasAlServidor } from "./limiteUpstream";
import { servidorDeLaPersona, validarCaducidadToken } from "./manejadoresServidores";

type FilaServidor = typeof servidoresMcp.$inferSelect;

/** El servidor multiuso de la persona, listo para hablar con su perfil del MCP; si no, 404 (o 409 si está desconectado). */
async function servidorMultiuso(
  srv: Servidor,
  idUsuario: string,
  sid: string,
): Promise<{ fila: FilaServidor; cliente: ClienteMultiuso; perfil: string }> {
  const fila = await servidorDeLaPersona(srv, idUsuario, sid);
  if (fila.tipo !== TIPO_MULTIUSO) throw noEncontrado();
  if (!fila.conectado) throw new ErrorHttp(409, "server_disconnected");
  return { fila, ...(await clienteDeMultiuso(srv, fila)) };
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
    buttons: m.buttons ?? [],
    fields: m.fields.map((c) => ({
      name: c.name,
      type: c.type,
      secret: c.secret,
      required: c.required,
      max: c.max,
      label: c.label,
      allowed_host: c.allowed_host,
      group: c.group ?? null,
      action: c.action ?? null,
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
    /** Solo en el módulo de Instagram: caducidad del token (fecha de emisión, «válido por» y antelación del aviso). */
    token_issued_on: z.string().nullable().optional(),
    token_valid_days: z.number().optional(),
    token_warning_days: z.number().nullable().optional(),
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
  // La caducidad se valida ANTES de tocar el MCP: un dato mal escrito no deja nada a medias.
  const conCaducidad =
    cuerpo.token_issued_on !== undefined ||
    cuerpo.token_valid_days !== undefined ||
    cuerpo.token_warning_days !== undefined;
  if (conCaducidad && modulo !== "instagram")
    throw validacion([{ field: "token_issued_on", code: "invalid" }]);
  const caducidad = validarCaducidadToken(
    {
      issuedOn: cuerpo.token_issued_on,
      validDays: cuerpo.token_valid_days,
      warningDays: cuerpo.token_warning_days,
    },
    fila,
  );
  // 422 con el campo y el motivo (nunca el valor) si no es válido; 404 si el módulo no existe.
  await cliente.guardarModulo(perfil, modulo, cuerpo.fields, idioma);
  const [catalogo, activos] = await Promise.all([
    cliente.catalogo(perfil, idioma),
    cliente.modulosActivos(perfil),
  ]);
  const m = catalogo.find((x) => x.id === modulo);
  if (!m) throw noEncontrado();
  if (conCaducidad) {
    await srv.bd.update(servidoresMcp).set(caducidad).where(eq(servidoresMcp.id, fila.id));
    if (typeof cuerpo.token_warning_days === "number")
      await activarAlertaToken(srv.bd, idUsuario, "instagram");
  }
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

/** Ayuda de configuración de un campo (p. ej. «Detectar mi chat»). No guarda nada ni deja rastro del valor. */
export async function moduloAccion(req: Request, srv: Servidor, p: Parametros): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  limitarLlamadasAlServidor(srv, idUsuario);
  const { fila, cliente, perfil } = await servidorMultiuso(srv, idUsuario, p.sid ?? "");
  const cuerpo = await leerJson(req, Guardar);
  const resultado = await cliente.ejecutarAccion(
    perfil,
    p.mid ?? "",
    p.aid ?? "",
    cuerpo.fields,
    idiomaDe(req),
  );
  await anotar(srv.bd, {
    actor: idUsuario,
    propietario: idUsuario,
    accion: "servidor.modulo_accion",
    servidor: fila.id,
    // Solo QUÉ se pidió: nunca los valores escritos (pueden ser un token).
    detalles: { modulo: p.mid ?? "", accion: p.aid ?? "" },
    ip: ipDe(req),
  });
  return json({ result: resultado });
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
