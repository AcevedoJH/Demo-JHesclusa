/**
 * Fake `fetch` to test the HTTP layer without a network: it is told what to answer for each route and
 * it stores all calls so method, headers and body can be checked.
 */
export interface Llamada {
  url: string;
  metodo: string;
  cabeceras: Record<string, string>;
  cuerpo: unknown;
}
type Respuesta = { estado?: number; json?: unknown; cabeceras?: Record<string, string> } | Error;
type Manejador = Respuesta | ((l: Llamada) => Respuesta);

export function crearFetchFalso(rutas: Record<string, Manejador | Manejador[]> = {}) {
  const llamadas: Llamada[] = [];
  const colas = new Map<string, Manejador[]>();
  for (const [k, v] of Object.entries(rutas)) colas.set(k, Array.isArray(v) ? [...v] : [v]);

  const fetchFalso = (async (url: string, init: RequestInit = {}) => {
    const l: Llamada = {
      url,
      metodo: init.method ?? "GET",
      cabeceras: (init.headers ?? {}) as Record<string, string>,
      cuerpo: init.body ? JSON.parse(init.body as string) : undefined,
    };
    llamadas.push(l);
    // It looks first for "METHOD full-route" and then "METHOD route-without-query".
    const clave = `${l.metodo} ${l.url}`;
    const clave2 = `${l.metodo} ${l.url.split("?")[0]}`;
    const cola = colas.get(clave) ?? colas.get(clave2);
    if (!cola) throw new Error(`Sin respuesta preparada para ${clave}`);
    const m = cola.length > 1 ? cola.shift()! : cola[0]!;
    const r = typeof m === "function" ? m(l) : m;
    if (r instanceof Error) throw r;
    const estado = r.estado ?? 200;
    return new Response(r.json === undefined ? null : JSON.stringify(r.json), {
      status: estado,
      headers: { "Content-Type": "application/json", ...(r.cabeceras ?? {}) },
    });
  }) as unknown as typeof fetch;

  return { fetch: fetchFalso, llamadas };
}
