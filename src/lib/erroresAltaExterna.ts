/**
 * Del error del alta de un servidor EXTERNO al texto que ve la persona (BE-6, 6.4). El servidor da un
 * `motivo` estable (`ip_literal`, `token_rejected`…); aquí se elige la frase. Sin motivo conocido → `null`
 * y la pantalla usa su mensaje general.
 */
import { ErrorFuente } from "@/datos/errores";
import type { ClaveTexto } from "@/i18n/es";

const POR_MOTIVO: Record<string, ClaveTexto> = {
  // Dirección no permitida (anti-SSRF)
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
  // La comprobación del servidor
  token_rejected: "extErrToken",
  unreachable: "extErrUnreachable",
  not_mcp: "extErrNotMcp",
  timeout: "extErrTimeout",
  too_many_tools: "extErrTools",
  tools_too_large: "extErrTools",
  invalid_tool_name: "extErrTools",
  duplicate_tool_name: "extErrTools",
  // Declaración y límites
  declaration_outdated: "extErrOutdated",
  declaration_mismatch: "extErrOutdated",
  declaration_unknown: "extErrOutdated",
  external_limit: "extErrLimit",
};

export function claveErrorAltaExterna(err: unknown): ClaveTexto | null {
  if (!(err instanceof ErrorFuente)) return null;
  if (err.codigo === "estado") return null; // ya existe, conflicto…: lo trata la pantalla
  const motivo = err.detalle.motivo;
  return motivo !== undefined ? (POR_MOTIVO[motivo] ?? null) : null;
}
