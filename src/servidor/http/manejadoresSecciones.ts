/**
 * `GET /sections`: the menu's daily-use sections. One section per server category and ONLY if the person has some
 * connected server in it (no empty sections). Each one brings its servers (for the selector at the top) and the pending counters: that of each server with an
 * approval queue and the category's total.
 *
 * A server disconnected by the person, disabled by the owner or on a blocked domain does not count. The state
 * comes from the database (like `GET /servers`); the counter is requested from the originating server with the same
 * protections as the rest (limits and timeouts) and, if it does not answer, stays `null` without breaking the response.
 */
import { eq } from "drizzle-orm";
import { servidoresMcp } from "../bd/esquema";
import { conEstadoAlDia } from "../mcp/salud";
import { hostEstaBloqueado } from "../seguridad/hostsBloqueados";
import { CATEGORIAS_SERVIDOR } from "@/lib/categoriasServidor";
import { clienteDe } from "./manejadoresCola";
import { exigirSesion, json, type Servidor } from "./contexto";

type Fila = typeof servidoresMcp.$inferSelect;

/** Publications pending approval on a server with a queue; `null` if unknown (offline or no queue). */
async function pendientesDe(srv: Servidor, f: Fila): Promise<number | null> {
  if (f.tipo !== "approval-queue" || f.ultimoEstado !== "online") return null;
  try {
    const e = await clienteDe(srv, f).estadisticas();
    return e.counts["pending_approval"] ?? 0;
  } catch {
    return null;
  }
}

export async function seccionesListar(req: Request, srv: Servidor): Promise<Response> {
  const { idUsuario } = await exigirSesion(req, srv);
  const filas = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(eq(servidoresMcp.propietario, idUsuario));
  // Only the state of the connected ones is updated (a disconnected one is never checked).
  const candidatos = await Promise.all(
    filas.filter((f) => f.conectado && !f.desactivadoPorTitular).map((f) => conEstadoAlDia(srv, f)),
  );
  const usables: Fila[] = [];
  for (const f of candidatos) {
    if (f.conectado && !(f.host && (await hostEstaBloqueado(srv.bd, f.host)))) usables.push(f);
  }
  usables.sort((x, y) => x.nombre.localeCompare(y.nombre, "es") || x.slug.localeCompare(y.slug));
  const contadores = await Promise.all(usables.map((f) => pendientesDe(srv, f)));

  const items = CATEGORIAS_SERVIDOR.flatMap((categoria) => {
    const servidores = usables
      .map((f, i) => ({ f, pendientes: contadores[i] }))
      .filter((x) => x.f.categoria === categoria);
    if (servidores.length === 0) return [];
    const conocidos = servidores.map((x) => x.pendientes).filter((n): n is number => n !== null);
    return [
      {
        category: categoria,
        pending_approval: conocidos.length ? conocidos.reduce((a, b) => a + b, 0) : null,
        servers: servidores.map(({ f, pendientes }) => ({
          id: f.id,
          name: f.nombre,
          slug: f.slug,
          origin: f.origen,
          type: f.tipo,
          status: f.ultimoEstado === "online" ? "online" : "offline",
          down_since: f.ultimoEstado === "online" ? null : (f.caidoDesde?.toISOString() ?? null),
          pending_approval: pendientes,
        })),
      },
    ];
  });
  return json({ items });
}
