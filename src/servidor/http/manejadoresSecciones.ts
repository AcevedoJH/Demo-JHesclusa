/**
 * `GET /sections` (BE-8, ADR-029/030): las secciones de uso diario del menú. Una sección por categoría de
 * servidor y SOLO si la persona tiene en ella algún servidor conectado (nada de secciones vacías). Cada una trae
 * sus servidores (para el selector de arriba) y los contadores de pendientes: el de cada servidor con cola de
 * aprobación y la suma de la categoría.
 *
 * Un servidor desconectado (ADR-031), desactivado por el titular o de un dominio bloqueado no cuenta. El estado
 * sale de la base de datos (como `GET /servers`); el contador se pide al servidor de origen con las mismas
 * protecciones que el resto (límites y tiempos) y, si no responde, queda en `null` sin romper la respuesta.
 */
import { eq } from "drizzle-orm";
import { servidoresMcp } from "../bd/esquema";
import { conEstadoAlDia } from "../mcp/salud";
import { hostEstaBloqueado } from "../seguridad/hostsBloqueados";
import { CATEGORIAS_SERVIDOR } from "@/lib/categoriasServidor";
import { clienteDe } from "./manejadoresCola";
import { exigirSesion, json, type Servidor } from "./contexto";

type Fila = typeof servidoresMcp.$inferSelect;

/** Publicaciones pendientes de aprobar en un servidor con cola; `null` si no se sabe (sin conexión o sin cola). */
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
  // Solo se actualiza el estado de los conectados (un desconectado no se comprueba nunca).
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
