/**
 * Los TRABAJOS (propuestas de los agentes) del MCP multiuso tal como los entrega su puerta de administración
 * (`GET /jobs`, doc 37 §2), y su traducción a la forma que ya usa el panel para las publicaciones.
 *
 * El MCP multiuso sirve tres módulos con vistas distintas, todas con `module`, `id`, `status` y `version`:
 *   - `instagram`: plana (`media_type`, `media_url`, `caption`…). El panel la conoce anidada (`request`), igual que
 *     la del MCP de RecuperaFit; aquí se traduce para que la bandeja de Instagram funcione sin cambios.
 *   - `webhook`: `event`, `payload` y `result.http_status`. NUNCA la dirección ni el secreto de firma.
 *   - `email`: `to`, `subject`, `text`, `recipients_count`, `content_erased` (el contenido se borra al rechazar o
 *     caducar y a los 30 días: entonces vienen a `null`) y `result.http_status`. NUNCA la clave del proveedor.
 *
 * Todo lo que llega se VALIDA con Zod: una vista con un campo de más se tolera (el MCP puede crecer), pero una a la
 * que le falta algo, o con un secreto donde no debe, no pasa.
 */
import { z } from "zod";

const Estado = z.enum([
  "pending_approval",
  "rejected",
  "pending",
  "processing",
  "published",
  "failed",
]);
const Comun = {
  id: z.string(),
  status: Estado,
  version: z.number().int(),
  created_at: z.string(),
  updated_at: z.string(),
  approved_at: z.string().nullable().optional(),
  published_at: z.string().nullable().optional(),
  /** Código estable del motivo (`ig_auth`, `missed_window`, `rejected_by_user`…) y su frase ya traducida. */
  reason_code: z.string().nullable().optional(),
  reason: z.string().nullable().optional(),
};

const ComprobacionMedio = z.object({
  ok: z.boolean(),
  problems: z.array(z.object({ code: z.string(), message: z.string() })).default([]),
  warnings: z.array(z.object({ code: z.string(), message: z.string() })).default([]),
  info: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  unverified: z.array(z.string()).default([]),
  checked_at: z.string(),
});

const Instagram = z.object({
  ...Comun,
  module: z.literal("instagram"),
  media_type: z.enum(["IMAGE", "REELS", "STORIES"]),
  media_url: z.string(),
  caption: z.string().nullable().optional(),
  alt_text: z.string().nullable().optional(),
  share_to_feed: z.boolean().nullable().optional(),
  publish_at: z.string().nullable().optional(),
  result: z.object({ media_id: z.string() }).nullable().optional(),
  media_check: ComprobacionMedio.nullable().optional(),
});

const Resultado = z.object({ http_status: z.number().int() }).nullable().optional();

const Webhook = z.object({
  ...Comun,
  module: z.literal("webhook"),
  event: z.string().nullable().optional(),
  payload: z.unknown(),
  result: Resultado,
});

const Correo = z.object({
  ...Comun,
  module: z.literal("email"),
  to: z.array(z.string()).nullable().optional(),
  subject: z.string().nullable().optional(),
  text: z.string().nullable().optional(),
  recipients_count: z.number().int(),
  content_erased: z.boolean(),
  result: Resultado,
});

export const EsquemaTrabajoMultiuso = z.discriminatedUnion("module", [Instagram, Webhook, Correo]);
export type TrabajoMultiuso = z.infer<typeof EsquemaTrabajoMultiuso>;
export const EsquemaListaTrabajos = z.object({
  jobs: z.array(EsquemaTrabajoMultiuso),
  next_cursor: z.string().nullable(),
});

/** Quita las claves a `undefined`/`null` que el navegador no necesita. */
const sinVacios = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== null),
  ) as Partial<T>;

/**
 * La forma que entrega el panel al navegador. Instagram se TRADUCE a la de las demás publicaciones del panel
 * (`request` anidado, `rejection_reason`, `error`); webhook y correo van tal cual (con `module`), porque su vista
 * es otra y la bandeja los pinta con su propio detalle.
 */
export function trabajoAPanel(j: TrabajoMultiuso): Record<string, unknown> {
  if (j.module !== "instagram") return { ...j };
  return sinVacios({
    id: j.id,
    module: "instagram",
    status: j.status,
    version: j.version,
    created_at: j.created_at,
    updated_at: j.updated_at,
    publish_at: j.publish_at ?? j.created_at,
    // El MCP multiuso no dice quién propuso (solo hay un agente por servidor): se muestra como «agent».
    created_by: "agent",
    request: sinVacios({
      media_type: j.media_type,
      media_url: j.media_url,
      caption: j.caption,
      alt_text: j.alt_text,
      share_to_feed: j.share_to_feed,
    }),
    media_check: j.media_check ?? undefined,
    approved_at: j.approved_at,
    rejection_reason: j.status === "rejected" ? j.reason : undefined,
    error: j.status === "failed" ? j.reason : undefined,
    reason_code: j.reason_code,
    reason: j.reason,
    result: j.result,
    edits: [],
  });
}
