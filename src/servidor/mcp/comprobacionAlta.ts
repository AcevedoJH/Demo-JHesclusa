/**
 * Comprobaciones de un servidor ANTES de guardarlo (las usan el comando `servidor` y el alta desde el panel):
 *  - su API de administración responde con ese token y dice ser de tipo `approval-queue` (manifiesto);
 *  - su endpoint MCP (el de los agentes) está vivo y acepta su token.
 * Los motivos son códigos estables; cada llamador los traduce a su mensaje.
 */
import { z } from "zod";

export type MotivoComprobacion =
  | "unreachable" //        no responde (o la dirección no existe)
  | "token_rejected" //     responde, pero rechaza el token
  | "not_approval_queue" // no declara la capacidad de cola de aprobación
  | "endpoint_unreachable"
  | "endpoint_token_rejected"
  | "endpoint_status";

export class ErrorComprobacion extends Error {
  constructor(
    public readonly motivo: MotivoComprobacion,
    /** Texto para personas, p. ej. «/healthz respondió 500». */
    public readonly detalle: string,
  ) {
    super(motivo);
    this.name = "ErrorComprobacion";
  }
}

export interface ManifiestoComprobado {
  nombre: string;
  version: string;
  contrato: string;
}

const EsquemaManifiestoAlta = z.object({
  name: z.string(),
  version: z.string(),
  contract_version: z.string(),
  capabilities: z.array(z.string()),
});

/**
 * La API de administración responde con ese token y es de tipo `approval-queue`. Se pregunta directamente (sin pasar
 * por el cliente de la cola, que esconde un token rechazado detrás de un error genérico) para poder decir si el
 * problema es la dirección o el token.
 */
export async function comprobarManifiesto(
  urlAdmin: string,
  tokenAdmin: string,
  fetchMcp?: typeof fetch,
): Promise<ManifiestoComprobado> {
  const f = fetchMcp ?? fetch;
  let r: Response;
  try {
    r = await f(`${urlAdmin.replace(/\/+$/, "")}/admin/manifest`, {
      headers: { authorization: `Bearer ${tokenAdmin}` },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new ErrorComprobacion("unreachable", "no responde");
  }
  if (r.status === 401 || r.status === 403) {
    await r.body?.cancel();
    throw new ErrorComprobacion("token_rejected", "rechaza el token");
  }
  if (!r.ok) {
    await r.body?.cancel();
    throw new ErrorComprobacion("unreachable", `respondió ${r.status}`);
  }
  let m;
  try {
    m = EsquemaManifiestoAlta.parse(await r.json());
  } catch {
    throw new ErrorComprobacion("unreachable", "respuesta que no es la de un servidor MCP");
  }
  if (!m.capabilities.includes("approval-queue")) {
    throw new ErrorComprobacion(
      "not_approval_queue",
      `El servidor «${m.name}» no declara la capacidad approval-queue`,
    );
  }
  return { nombre: m.name, version: m.version, contrato: m.contract_version };
}

/**
 * El endpoint MCP está vivo (`GET /healthz`, sin autenticación) y acepta el token (`GET /sse`). Se cierra la
 * conexión en cuanto llegan las cabeceras: no se queda ninguna sesión abierta.
 */
export async function comprobarEndpointMcp(
  urlMcp: string,
  tokenMcp: string,
  fetchMcp?: typeof fetch,
): Promise<void> {
  const f = fetchMcp ?? fetch;
  const base = urlMcp.replace(/\/+$/, "");
  const control = new AbortController();
  const plazo = setTimeout(() => control.abort(), 5000);
  try {
    const vivo = await f(`${base}/healthz`, { signal: control.signal });
    await vivo.body?.cancel();
    if (!vivo.ok) {
      throw new ErrorComprobacion("endpoint_status", `/healthz respondió ${vivo.status}`);
    }
    const canal = await f(`${base}/sse`, {
      headers: { authorization: `Bearer ${tokenMcp}`, accept: "text/event-stream" },
      signal: control.signal,
    });
    const tipo = canal.headers.get("content-type") ?? "";
    await canal.body?.cancel();
    if (!canal.ok || !tipo.includes("text/event-stream")) {
      throw canal.status === 401 || canal.status === 403
        ? new ErrorComprobacion("endpoint_token_rejected", "rechaza el token")
        : new ErrorComprobacion("endpoint_status", `/sse respondió ${canal.status}`);
    }
  } catch (err) {
    if (err instanceof ErrorComprobacion) throw err;
    throw new ErrorComprobacion("endpoint_unreachable", "no responde");
  } finally {
    clearTimeout(plazo);
    control.abort();
  }
}
