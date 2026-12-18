/**
 * Modules of a multipurpose server: what the person activates and configures on their server.
 *   - `GET    /servers/:sid/modules[?lang=es|en]`  module catalogue (fields, tools) + what is already configured.
 *   - `PUT    /servers/:sid/modules/:mid`          `{ fields }`: activates or updates a module.
 *   - `DELETE /servers/:sid/modules/:mid`          deactivates the module and deletes its credentials in the MCP.
 *
 * The panel is only a CHANNEL: it validates the shape, forwards to the MCP (which really validates and encrypts) and returns the result.
 * SECRETS NEVER COME BACK: of each secret field only `stored: true` is said; to change it a new one is sent
 * and to keep it it is simply not sent. Neither the panel nor its log store the values (the audit trail carries the
 * NAMES of the fields touched, never their values).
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

/** The person's multipurpose server, ready to talk to their MCP profile; otherwise 404 (or 409 if disconnected). */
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

/** A module as the browser sees it: schema + non-secret configuration + which secrets are stored. */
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
      // A secret never carries a value: only whether one is already stored.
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

// Simple values and few fields: the rest is validated by the MCP with the module's schema.
const Guardar = z
  .object({
    fields: z.record(
      z.string().regex(/^[a-z][a-z0-9_]{0,40}$/),
      z.union([z.string().max(5000), z.number(), z.boolean()]),
    ),
    /** Only in the Instagram module: token expiry (issue date, "valid for" and warning lead time). */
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
  // Expiry is validated BEFORE touching the MCP: a mistyped value leaves nothing half-done.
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
  // 422 with the field and the reason (never the value) if invalid; 404 if the module does not exist.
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
  // The menu section follows the first module: an "other" server moves to the category of its module.
  const categoria = CATEGORIA_POR_MODULO[modulo];
  if (categoria && fila.categoria === "otros" && categoria !== "otros") {
    await srv.bd.update(servidoresMcp).set({ categoria }).where(eq(servidoresMcp.id, fila.id));
  }
  await anotar(srv.bd, {
    actor: idUsuario,
    propietario: idUsuario,
    accion: "servidor.modulo_guardar",
    servidor: fila.id,
    // Only the field NAMES: never their values.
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

/** Configuration help for a field (e.g. "Detect my chat"). It stores nothing and leaves no trace of the value. */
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
    // Only WHAT was requested: never the values typed (they may be a token).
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
