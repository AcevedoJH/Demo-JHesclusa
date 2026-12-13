/**
 * Cliente de la API de administración del MCP MULTIUSO (puerta :3001, contrato del doc 37). Es el ÚNICO sitio del
 * panel que habla con ese servicio. Convive con `ClienteCola` (que habla el contrato del doc 05 con el MCP de
 * RecuperaFit y no se toca).
 *
 * Reglas (iguales que las de `ClienteCola`, más las propias de este contrato):
 *  - El secreto maestro NUNCA viaja: cada petición lleva el token DERIVADO de su ámbito (`tokenDerivado.ts`).
 *  - Por servidor (perfil): cabecera `X-Profile-Id` y token derivado de ese perfil. El alta y el estado usan el de
 *    servicio. Un id con forma inválida se rechaza aquí, antes de salir.
 *  - `Accept-Language` se reenvía para que los textos del catálogo lleguen en el idioma de la persona.
 *  - Todo lo que llega se VALIDA con Zod antes de pasarlo al navegador. Los secretos no se devuelven nunca: el MCP
 *    solo dice «guardado» (`stored`), y el cliente tampoco acepta otra cosa.
 *  - Los errores se traducen a los códigos del panel. Un fallo de red, un token mal puesto o una respuesta rara son
 *    `502 upstream_error` SIN detalles. Un 429 es «espera N s», NUNCA «token inválido».
 */
import { registrarError } from "../registro";
import { z } from "zod";
import { ErrorHttp, errorDelServidorDeOrigen, noEncontrado, validacion } from "../http/errores";
import { EsquemaListaTrabajos, EsquemaTrabajoMultiuso } from "./trabajosMultiuso";
import { AMBITO_SERVICIO, FORMATO_PERFIL_MCP, derivarTokenAdmin } from "./tokenDerivado";

export interface DestinoMultiuso {
  /** Dirección interna de la puerta de administración, p. ej. `http://multipurpose-mcp:3001` (sin barra final). */
  urlBase: string;
  /** Secreto maestro (`ADMIN_TOKEN` del MCP), descifrado un instante antes de usarlo. No se envía nunca tal cual. */
  secretoMaestro: string;
}

export type Idioma = "es" | "en";

const ESPERA_MS = 10_000;
const FORMATO_MODULO = /^[a-z][a-z0-9_]{1,30}$/;

/* ------------------------------- Esquemas ------------------------------- */

const EsquemaCampo = z.object({
  name: z.string(),
  type: z.string(),
  secret: z.boolean(),
  required: z.boolean(),
  max: z.number().int().nullable(),
  label: z.string(),
  allowed_host: z.string().nullable(),
  // Opcionales: un MCP anterior no los manda (entonces el campo no tiene grupo ni ayuda).
  group: z.object({ id: z.string(), label: z.string() }).nullable().optional(),
  action: z.object({ id: z.string(), label: z.string() }).nullable().optional(),
});
export type CampoModuloMcp = z.infer<typeof EsquemaCampo>;

const EsquemaModuloCatalogo = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  enabled: z.boolean(),
  fields: z.array(EsquemaCampo),
  tools: z.array(z.object({ name: z.string(), description: z.string() })),
  buttons: z.array(z.object({ id: z.string(), label: z.string() })).optional(),
});
export type ModuloCatalogo = z.infer<typeof EsquemaModuloCatalogo>;

/** Un módulo activado: la configuración NO secreta y, de cada secreto, solo que está guardado. */
const EsquemaModuloActivo = z.object({
  id: z.string(),
  config: z.record(z.string(), z.unknown()),
  secrets: z.record(z.string(), z.object({ stored: z.literal(true) })),
});
export type ModuloActivoMcp = z.infer<typeof EsquemaModuloActivo>;

const EsquemaEstado = z.object({
  admin_token: z.object({
    rotated_at: z.string().nullable(),
    age_days: z.number().int().nullable(),
    max_age_days: z.number().int(),
    overdue: z.boolean().nullable(),
    next_configured: z.boolean(),
    next_stale: z.boolean(),
  }),
  in_flight: z.object({
    total: z.number().int(),
    instagram: z.number().int(),
    webhook: z.number().int(),
    email: z.number().int(),
  }),
});
export type EstadoMcp = z.infer<typeof EsquemaEstado>;

const EsquemaAlta = z.object({
  profile_id: z.string().regex(FORMATO_PERFIL_MCP),
  token: z.string().min(1),
});

/* ------------------------------- Errores -------------------------------- */

/** Traduce una respuesta de error del MCP multiuso (`{ error: { code, params, message } }`) a un error del panel. */
export async function traducirErrorMultiuso(r: Response): Promise<ErrorHttp> {
  let cuerpo: { error?: { code?: unknown; params?: Record<string, unknown> } } = {};
  try {
    cuerpo = (await r.json()) as typeof cuerpo;
  } catch {
    /* sin cuerpo JSON: se decide solo por el estado */
  }
  const codigo = typeof cuerpo.error?.code === "string" ? cuerpo.error.code : "";
  const params = cuerpo.error?.params ?? {};
  switch (r.status) {
    case 404:
      return noEncontrado();
    case 409:
      // `not_editable`, `invalid_state`, `module_not_enabled`, `queue_full`: la persona ve el motivo estable.
      return new ErrorHttp(409, codigo === "not_editable" ? "not_editable" : "conflict");
    case 412: {
      const actual = Number(params["current"]);
      return new ErrorHttp(412, "version_conflict", {
        ...(Number.isInteger(actual) ? { currentVersion: actual } : {}),
      });
    }
    case 422: {
      // Al aprobar, el MCP vuelve a mirar el archivo: si ya no vale, error propio (como en la cola de RecuperaFit).
      if (codigo === "media_rejected") return new ErrorHttp(422, "media_not_accepted");
      // Configuración de módulo no válida: se dice QUÉ campo y por qué, nunca el valor.
      const campo = typeof params["field"] === "string" ? params["field"] : "body";
      const problema = typeof params["problem"] === "string" ? params["problem"] : "invalid";
      return validacion([{ field: campo, code: problema }]);
    }
    case 400:
    case 413:
      return validacion([{ field: "body", code: "invalid" }]);
    case 429: {
      // Demasiadas peticiones (o demasiados fallos de entrada): hay que ESPERAR, no es un token inválido.
      const espera = Number(r.headers.get("retry-after") ?? params["retry_after"]);
      return new ErrorHttp(429, "rate_limited", {
        retryAfter: Number.isFinite(espera) && espera > 0 ? espera : 5,
      });
    }
    default:
      // 401/403 (token mal puesto), 5xx…: algo falla en la conexión, no en la persona.
      registrarError({
        mensaje: "mcp_multiuso_respuesta_inesperada",
        estado: r.status,
        codigo: codigo.slice(0, 40),
      });
      return errorDelServidorDeOrigen();
  }
}

/* ------------------------------- Cliente -------------------------------- */

export class ClienteMultiuso {
  constructor(
    private readonly destino: DestinoMultiuso,
    /** Inyectable para las pruebas. */
    private readonly peticionar: typeof fetch = fetch,
  ) {}

  private async enviar(
    metodo: string,
    ruta: string,
    opciones: {
      /** Ámbito del token: el id del servidor, o `service`. */
      ambito: string;
      /** Si la ruta es «de un servidor», su id va también en `X-Profile-Id`. */
      perfil?: string;
      cuerpo?: unknown;
      idioma?: Idioma;
      espera?: number;
      /** Versión que la persona está viendo (`If-Match`): si ya cambió, el MCP responde 412. */
      version?: number;
      consulta?: Record<string, string | undefined>;
    },
  ): Promise<Response> {
    const cabeceras: Record<string, string> = {
      authorization: `Bearer ${derivarTokenAdmin(this.destino.secretoMaestro, opciones.ambito)}`,
    };
    if (opciones.perfil !== undefined) cabeceras["x-profile-id"] = opciones.perfil;
    if (opciones.idioma !== undefined) cabeceras["accept-language"] = opciones.idioma;
    if (opciones.cuerpo !== undefined) cabeceras["content-type"] = "application/json";
    if (opciones.version !== undefined) cabeceras["if-match"] = `"${opciones.version}"`;
    const url = new URL(`${this.destino.urlBase}${ruta}`);
    for (const [k, v] of Object.entries(opciones.consulta ?? {}))
      if (v !== undefined) url.searchParams.set(k, v);
    let r: Response;
    try {
      r = await this.peticionar(url, {
        method: metodo,
        headers: cabeceras,
        body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
        signal: AbortSignal.timeout(opciones.espera ?? ESPERA_MS),
      });
    } catch (e) {
      // Sin conexión, tiempo agotado… Solo el tipo de fallo: nunca la URL ni el token.
      registrarError({
        mensaje: "mcp_multiuso_sin_conexion",
        error: e instanceof Error ? e.name : "desconocido",
      });
      throw errorDelServidorDeOrigen();
    }
    if (!r.ok) throw await traducirErrorMultiuso(r);
    return r;
  }

  private async leer<T>(r: Response, esquema: z.ZodType<T>): Promise<T> {
    try {
      return esquema.parse(await r.json());
    } catch {
      registrarError({ mensaje: "mcp_multiuso_respuesta_invalida" });
      throw errorDelServidorDeOrigen();
    }
  }

  /** Un id de servidor con forma inválida ni sale: el MCP daría el mismo 404 que uno inexistente. */
  private perfil(id: string): string {
    if (!FORMATO_PERFIL_MCP.test(id)) throw noEncontrado();
    return id;
  }

  private modulo(id: string): string {
    if (!FORMATO_MODULO.test(id)) throw noEncontrado();
    return id;
  }

  /* ---- Servicio (token de ámbito `service`) ---- */

  /** Estado del servicio: días del token de administración, rotación a medias y envíos en vuelo. Sin secretos. */
  async estado() {
    return this.leer(
      await this.enviar("GET", "/status", { ambito: AMBITO_SERVICIO }),
      EsquemaEstado,
    );
  }

  /**
   * Da de alta un servidor (perfil). Devuelve su id y el token del AGENTE, que solo existe en esta respuesta: quien
   * llama debe guardarlo cifrado para el gateway y no mostrarlo.
   */
  async crearPerfil() {
    const a = await this.leer(
      await this.enviar("POST", "/profiles", { ambito: AMBITO_SERVICIO }),
      EsquemaAlta,
    );
    return { profileId: a.profile_id, tokenAgente: a.token };
  }

  /* ---- De un servidor (token derivado de su id) ---- */

  /** Da de baja el servidor y borra todo lo suyo en el MCP. */
  async borrarPerfil(id: string): Promise<void> {
    const p = this.perfil(id);
    const r = await this.enviar("DELETE", `/profiles/${p}`, { ambito: p });
    await r.body?.cancel();
  }

  /**
   * Pausa de moderación: el MCP deja de aceptar el token del agente y de mover sus colas (nada se borra). Idempotente.
   */
  async pausarPerfil(id: string): Promise<void> {
    const p = this.perfil(id);
    const r = await this.enviar("POST", `/profiles/${p}/pause`, { ambito: p });
    await r.body?.cancel();
  }

  /** Levanta la pausa. Idempotente. */
  async reanudarPerfil(id: string): Promise<void> {
    const p = this.perfil(id);
    const r = await this.enviar("POST", `/profiles/${p}/resume`, { ambito: p });
    await r.body?.cancel();
  }

  /** Emite un token de agente nuevo (el anterior deja de valer). */
  async rotarTokenAgente(id: string) {
    const p = this.perfil(id);
    const a = await this.leer(
      await this.enviar("POST", `/profiles/${p}/rotate-token`, { ambito: p }),
      EsquemaAlta,
    );
    return { profileId: a.profile_id, tokenAgente: a.token };
  }

  /** Catálogo de módulos con sus campos, en el idioma de la persona y con lo que ya tiene activado. */
  async catalogo(id: string, idioma: Idioma) {
    const p = this.perfil(id);
    const r = await this.enviar("GET", "/modules", { ambito: p, perfil: p, idioma });
    return (await this.leer(r, z.object({ modules: z.array(EsquemaModuloCatalogo) }))).modules;
  }

  /** Lo que el servidor tiene activado. Los secretos solo aparecen como «guardado». */
  async modulosActivos(id: string) {
    const p = this.perfil(id);
    const r = await this.enviar("GET", "/profile/modules", { ambito: p, perfil: p });
    return (await this.leer(r, z.object({ modules: z.array(EsquemaModuloActivo) }))).modules;
  }

  /**
   * Activa o actualiza un módulo. `campos` = `{ campo: valor }`. Un secreto que no se envía se CONSERVA (el MCP
   * lo permite si ya estaba guardado); uno que se envía lo reemplaza.
   */
  async guardarModulo(
    id: string,
    modulo: string,
    campos: Record<string, unknown>,
    idioma?: Idioma,
  ) {
    const p = this.perfil(id);
    const m = this.modulo(modulo);
    const r = await this.enviar("PUT", `/profile/modules/${m}`, {
      ambito: p,
      perfil: p,
      cuerpo: { fields: campos },
      ...(idioma === undefined ? {} : { idioma }),
    });
    return this.leer(r, EsquemaModuloActivo);
  }

  /**
   * Ayuda de configuración de un módulo (p. ej. «detectar mi chat de Telegram»): el MCP ejecuta la acción con lo escrito
   * en el formulario y devuelve un resultado. No guarda nada. Los errores de validación llegan como `validacion`.
   */
  async ejecutarAccion(
    id: string,
    modulo: string,
    accion: string,
    campos: Record<string, unknown>,
    idioma?: Idioma,
  ) {
    const p = this.perfil(id);
    const m = this.modulo(modulo);
    if (!FORMATO_MODULO.test(accion)) throw new ErrorHttp(404, "not_found");
    const r = await this.enviar("POST", `/profile/modules/${m}/actions/${accion}`, {
      ambito: p,
      perfil: p,
      cuerpo: { fields: campos },
      ...(idioma === undefined ? {} : { idioma }),
    });
    return (await this.leer(r, z.object({ result: z.record(z.string(), z.string()) }))).result;
  }

  /* ---- Cola de propuestas (módulos con aprobación): Instagram, webhook y correo ---- */

  /** Las propuestas de todos los módulos del servidor (o de uno), las más recientes primero. */
  async trabajos(
    id: string,
    filtro: { estado?: string; modulo?: string; limite?: number },
    idioma: Idioma,
  ) {
    const p = this.perfil(id);
    const r = await this.enviar("GET", "/jobs", {
      ambito: p,
      perfil: p,
      idioma,
      consulta: {
        status: filtro.estado,
        module: filtro.modulo,
        limit: filtro.limite === undefined ? undefined : String(filtro.limite),
      },
    });
    return this.leer(r, EsquemaListaTrabajos);
  }

  async trabajo(id: string, job: string, idioma: Idioma) {
    const p = this.perfil(id);
    const r = await this.enviar("GET", `/jobs/${encodeURIComponent(job)}`, {
      ambito: p,
      perfil: p,
      idioma,
    });
    return this.leer(r, EsquemaTrabajoMultiuso);
  }

  /** Solo Instagram y solo mientras espera aprobación (un webhook o un correo no se editan: 409 `not_editable`). */
  async editarTrabajo(
    id: string,
    job: string,
    version: number,
    actor: string,
    cambios: { caption?: string; alt_text?: string; publish_at?: string },
    idioma: Idioma,
  ) {
    const p = this.perfil(id);
    const r = await this.enviar("PATCH", `/jobs/${encodeURIComponent(job)}`, {
      ambito: p,
      perfil: p,
      idioma,
      version,
      cuerpo: { actor, ...cambios },
    });
    return this.leer(r, EsquemaTrabajoMultiuso);
  }

  async aprobarTrabajo(id: string, job: string, version: number, actor: string, idioma: Idioma) {
    const p = this.perfil(id);
    const r = await this.enviar("POST", `/jobs/${encodeURIComponent(job)}/approve`, {
      ambito: p,
      perfil: p,
      idioma,
      version,
      cuerpo: { actor },
    });
    return this.leer(r, EsquemaTrabajoMultiuso);
  }

  async rechazarTrabajo(
    id: string,
    job: string,
    version: number,
    actor: string,
    motivo: string,
    idioma: Idioma,
  ) {
    const p = this.perfil(id);
    const r = await this.enviar("POST", `/jobs/${encodeURIComponent(job)}/reject`, {
      ambito: p,
      perfil: p,
      idioma,
      version,
      cuerpo: { actor, reason: motivo },
    });
    return this.leer(r, EsquemaTrabajoMultiuso);
  }

  /** Desactiva el módulo y borra sus credenciales en el MCP. */
  async quitarModulo(id: string, modulo: string): Promise<void> {
    const p = this.perfil(id);
    const r = await this.enviar("DELETE", `/profile/modules/${this.modulo(modulo)}`, {
      ambito: p,
      perfil: p,
    });
    await r.body?.cancel();
  }
}
