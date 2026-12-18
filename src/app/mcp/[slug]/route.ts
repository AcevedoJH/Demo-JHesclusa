/**
 * MCP gateway (`/mcp/<slug>`): Claude Code arrives here with a gateway token. The logic lives in
 * `src/servidor/gateway/`. Streamable HTTP uses POST (messages), GET (event channel) and DELETE (close).
 */
import { servirGateway } from "@/servidor/gateway/servirGateway";

export const GET = servirGateway();
export const POST = servirGateway();
export const DELETE = servirGateway();
