/**
 * From the error of registering an EXTERNAL server to the text the person sees. The server gives a stable
 * `motivo` (`ip_literal`, `token_rejected`…); here the sentence is chosen. No known reason → `null`
 * and the screen uses its general message.
 */
import { ErrorFuente } from "@/datos/errores";
import type { ClaveTexto } from "@/i18n/es";

const POR_MOTIVO: Record<string, ClaveTexto> = {
  // Address not allowed (anti-SSRF)
  esquema_no_permitido: "extErrScheme",
  ip_literal: "extErrIp",
  host_interno: "extErrInternal",
  credenciales_en_url: "extErrCreds",
  puerto_no_permitido: "extErrPort",
  direccion_no_publica: "extErrPrivate",
  dns_no_resuelve: "extErrDns",
  host_bloqueado: "extErrBlocked",
  url_invalida: "extErrInvalidUrl",
  url_demasiado_larga: "extErrInvalidUrl",
  redireccion_no_permitida: "extErrRedirect",
  // The server's check
  token_rejected: "extErrToken",
  unreachable: "extErrUnreachable",
  not_mcp: "extErrNotMcp",
  timeout: "extErrTimeout",
  too_many_tools: "extErrTools",
  tools_too_large: "extErrTools",
  invalid_tool_name: "extErrTools",
  duplicate_tool_name: "extErrTools",
  // Declaration and limits
  declaration_outdated: "extErrOutdated",
  declaration_mismatch: "extErrOutdated",
  declaration_unknown: "extErrOutdated",
  external_limit: "extErrLimit",
};

export function claveErrorAltaExterna(err: unknown): ClaveTexto | null {
  if (!(err instanceof ErrorFuente)) return null;
  if (err.codigo === "estado") return null; // already exists, conflict…: handled by the screen
  const motivo = err.detalle.motivo;
  return motivo !== undefined ? (POR_MOTIVO[motivo] ?? null) : null;
}
