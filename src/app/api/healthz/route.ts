/**
 * Liveness check (`GET /api/healthz`) for the Docker and tunnel healthcheck. It only says that the
 * process responds: it does NOT query the database nor return any data.
 */
export async function GET(req: Request): Promise<Response> {
  // Reading something from the request marks it as dynamic: without this, Next would "freeze" it at build time.
  req.headers.get("host");
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
