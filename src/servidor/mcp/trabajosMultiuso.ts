/**
 * The JOBS (agents' proposals) of the multipurpose MCP as its administration door delivers them
 * (`GET /jobs`), and their translation to the shape the panel already uses for publications.
 *
 * The multipurpose MCP serves three modules with different views, all with `module`, `id`, `status` and `version`:
 *   - `instagram`: flat (`media_type`, `media_url`, `caption`…). The panel knows it nested (`request`), like
 *     that of the Instagram MCP; here it is translated so the Instagram inbox works unchanged.
 *   - `webhook`: `event`, `payload` and `result.http_status`. NEVER the address nor the signing secret.
 *   - `email`: `to`, `subject`, `text`, `recipients_count`, `content_erased` (the content is erased on rejection or
 *     expiry and after 30 days: then they come as `null`) and `result.http_status`. NEVER the provider's key.
 *
 * Everything that arrives is VALIDATED with Zod: a view with an extra field is tolerated (the MCP may grow), but one
 * that is missing something, or with a secret where there should be none, does not pass.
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
  /** Stable code of the reason (`ig_auth`, `missed_window`, `rejected_by_user`…) and its already-translated phrase. */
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

/** Removes the keys that are `undefined`/`null` that the browser does not need. */
const sinVacios = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== null),
  ) as Partial<T>;

/**
 * The shape the panel delivers to the browser. Instagram is TRANSLATED to that of the panel's other publications
 * (nested `request`, `rejection_reason`, `error`); webhook and email go as they are (with `module`), because their view
 * is different and the inbox paints them with their own detail.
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
    // The multipurpose MCP does not say who proposed (there is only one agent per server): it is shown as "agent".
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
