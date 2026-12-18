/**
 * The owner's control over EXTERNAL servers across the whole platform: see all, disable
 * one for everybody and block an entire domain. It is the emergency lever if a third party misbehaves: it takes effect
 * immediately (the gateway, health, "Explore" and re-confirmation respect it and open connections are closed).
 * Owner only, with 2FA (enforced by `autorizar`).
 */
import { and, eq, like, or } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { hostsBloqueados, servidoresMcp, user } from "../bd/esquema";
import { poolDe } from "../gateway/traductor";
import { dominiosDe } from "../seguridad/hostsBloqueados";
import { autorizar } from "./manejadoresCola";
import { ErrorHttp, noEncontrado, validacion } from "./errores";
import { ipDe, json, leerJson, sinContenido, type Parametros, type Servidor } from "./contexto";

/** Domain with at least two parts and a letters-only ending (so an IP or a bare internal name does not slip through). */
const DOMINIO = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const MAX_BLOQUEADOS = 500;

async function exigirTitular(req: Request, srv: Servidor) {
  const a = await autorizar(req, srv);
  if (a.rol !== "owner") throw new ErrorHttp(403, "forbidden");
  return a;
}

/** Leaves the domain in canonical form (lowercase, no trailing dot) or rejects it. */
export function normalizarDominio(entrada: string): string | null {
  const h = entrada.trim().toLowerCase().replace(/\.$/, "");
  return DOMINIO.test(h) ? h : null;
}

/** The external servers whose `host` is the domain or hangs under it. */
const dependientesDe = (host: string) =>
  and(
    eq(servidoresMcp.origen, "external"),
    or(eq(servidoresMcp.host, host), like(servidoresMcp.host, `%.${host}`)),
  );

/** `GET /admin/external-servers`: all external servers of all people. */
export async function externosListar(req: Request, srv: Servidor): Promise<Response> {
  await exigirTitular(req, srv);
  const filas = await srv.bd
    .select({ s: servidoresMcp, correo: user.email })
    .from(servidoresMcp)
    .innerJoin(user, eq(user.id, servidoresMcp.propietario))
    .where(eq(servidoresMcp.origen, "external"));
  const bloqueados = (
    await srv.bd.select({ host: hostsBloqueados.host }).from(hostsBloqueados)
  ).map((b) => b.host);
  const items = filas
    .map(({ s, correo }) => ({
      id: s.id,
      name: s.nombre,
      slug: s.slug,
      host: s.host ?? "",
      owner_email: correo,
      connected: s.conectado,
      status: s.ultimoEstado === "online" ? "online" : "offline",
      tools_count: s.herramientasN,
      requires_reconfirmation: s.requiereReconfirmacion,
      disabled_by_owner: s.desactivadoPorTitular,
      host_blocked: dominiosDe(s.host ?? "").some((d) => bloqueados.includes(d)),
      created_at: s.creadoEn.toISOString(),
    }))
    .sort((x, y) => x.host.localeCompare(y.host) || x.name.localeCompare(y.name));
  return json({ items, next_cursor: null });
}

async function cambiarDesactivado(
  req: Request,
  srv: Servidor,
  p: Parametros,
  desactivar: boolean,
): Promise<Response> {
  const a = await exigirTitular(req, srv);
  const cuerpo = await leerJson(
    req,
    z.object({ reason: z.string().trim().max(300).optional() }).strict(),
  );
  if (!/^[0-9a-f-]{36}$/i.test(p.sid ?? "")) throw noEncontrado();
  const [f] = await srv.bd
    .select()
    .from(servidoresMcp)
    .where(and(eq(servidoresMcp.id, p.sid ?? ""), eq(servidoresMcp.origen, "external")));
  if (!f) throw noEncontrado();
  const [nueva] = await srv.bd
    .update(servidoresMcp)
    .set({ desactivadoPorTitular: desactivar, version: f.version + 1 })
    .where(eq(servidoresMcp.id, f.id))
    .returning();
  // Open connections to that server are cut at once.
  await poolDe(srv).cerrarServidor(f.id);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    propietario: f.propietario,
    accion: desactivar ? "servidor.desactivar_titular" : "servidor.activar_titular",
    servidor: f.id,
    detalles: { host: f.host, ...(cuerpo.reason ? { motivo: cuerpo.reason } : {}) },
    ip: ipDe(req),
  });
  return json({ id: nueva.id, disabled_by_owner: nueva.desactivadoPorTitular });
}

/** `POST /admin/external-servers/:sid/disable`: the server stops being served to everybody (the person can remove it, not re-enable it). */
export const externoDesactivar = (req: Request, srv: Servidor, p: Parametros) =>
  cambiarDesactivado(req, srv, p, true);
/** `POST /admin/external-servers/:sid/enable`: allows it again. */
export const externoActivar = (req: Request, srv: Servidor, p: Parametros) =>
  cambiarDesactivado(req, srv, p, false);

/** `GET /admin/blocked-hosts` */
export async function hostsListar(req: Request, srv: Servidor): Promise<Response> {
  await exigirTitular(req, srv);
  const filas = await srv.bd.select().from(hostsBloqueados);
  filas.sort((a, b) => a.host.localeCompare(b.host));
  return json({
    items: filas.map((h) => ({
      host: h.host,
      reason: h.motivo,
      created_at: h.creadoEn.toISOString(),
    })),
    next_cursor: null,
  });
}

/** `POST /admin/blocked-hosts` `{host, reason?}`: blocks the domain and all those under it. */
export async function hostBloquear(req: Request, srv: Servidor): Promise<Response> {
  const a = await exigirTitular(req, srv);
  const c = await leerJson(
    req,
    z.object({ host: z.string().max(300), reason: z.string().trim().max(300).optional() }).strict(),
  );
  const host = normalizarDominio(c.host);
  if (!host) throw validacion([{ field: "host", code: "invalid" }]);
  const existentes = await srv.bd.select({ host: hostsBloqueados.host }).from(hostsBloqueados);
  if (existentes.some((h) => h.host === host)) throw new ErrorHttp(409, "already_exists");
  if (existentes.length >= MAX_BLOQUEADOS) throw new ErrorHttp(409, "limit_reached");
  await srv.bd
    .insert(hostsBloqueados)
    .values({ host, motivo: c.reason ?? "", bloqueadoPor: a.idUsuario });
  // Open connections to the servers of that domain are cut.
  const afectados = await srv.bd
    .select({ id: servidoresMcp.id })
    .from(servidoresMcp)
    .where(dependientesDe(host));
  for (const s of afectados) await poolDe(srv).cerrarServidor(s.id);
  await anotar(srv.bd, {
    actor: a.idUsuario,
    accion: "host.bloquear",
    detalles: { host, afectados: afectados.length, ...(c.reason ? { motivo: c.reason } : {}) },
    ip: ipDe(req),
  });
  return json({ host, reason: c.reason ?? "", affected_servers: afectados.length }, 201);
}

/** `DELETE /admin/blocked-hosts/:host` */
export async function hostDesbloquear(
  req: Request,
  srv: Servidor,
  p: Parametros,
): Promise<Response> {
  const a = await exigirTitular(req, srv);
  const host = normalizarDominio(decodeURIComponent(p.host ?? ""));
  if (!host) throw noEncontrado();
  const borrados = await srv.bd
    .delete(hostsBloqueados)
    .where(eq(hostsBloqueados.host, host))
    .returning({ host: hostsBloqueados.host });
  if (borrados.length === 0) throw noEncontrado();
  await anotar(srv.bd, {
    actor: a.idUsuario,
    accion: "host.desbloquear",
    detalles: { host },
    ip: ipDe(req),
  });
  return sinContenido();
}
