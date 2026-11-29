/**
 * Comprobación de vida (`GET /api/healthz`) para el healthcheck de Docker y del túnel. Solo dice que el
 * proceso responde: NO consulta la base de datos ni devuelve ningún dato.
 */
export async function GET(req: Request): Promise<Response> {
  // Leer algo de la petición lo marca como dinámico: sin esto, Next lo «congelaría» en la compilación.
  req.headers.get("host");
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
