/**
 * Checks on a server BEFORE saving it (used by the `servidor` command and by registration from the panel):
 *  - its administration API responds with that token and says it is of type `approval-queue` (manifest);
 *  - its MCP endpoint (the agents' one) is alive and accepts its token.
 * The reasons are stable codes; each caller translates them into its own message.
 */
import { z } from "zod";

export type MotivoComprobacion =
  | "unreachable" //        not responding (or the address does not exist)
  | "token_rejected" //     responds, but rejects the token
  | "not_approval_queue" // does not declare the approval-queue capability
  | "endpoint_unreachable"
  | "endpoint_token_rejected"
  | "endpoint_status";

export class ErrorComprobacion extends Error {
  constructor(
    public readonly motivo: MotivoComprobacion,
    /** Text for people, e.g. "/healthz answered 500". */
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
 * The administration API responds with that token and is of type `approval-queue`. It is asked directly (without going
 * through the queue client, which hides a rejected token behind a generic error) so it can say whether the
 * problem is the address or the token.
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
 * The MCP endpoint is alive (`GET /healthz`, unauthenticated) and accepts the token (`GET /sse`). The
 * connection is closed as soon as the headers arrive: no session is left open.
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
