/**
 * Gateway MCP (`/mcp/<slug>`): por aquí llega Claude Code con un token de gateway. La lógica está en
 * `src/servidor/gateway/` (ADR-022). Streamable HTTP usa POST (mensajes), GET (canal de eventos) y DELETE (cierre).
 */
import { servirGateway } from "@/servidor/gateway/servirGateway";

export const GET = servirGateway();
export const POST = servirGateway();
export const DELETE = servirGateway();
