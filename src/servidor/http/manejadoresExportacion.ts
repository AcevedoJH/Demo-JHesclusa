/**
 * `GET /me/export` (GDPR art. 15 and 20): the person downloads their account data as JSON. Also available
 * with the account suspended or blocked (right of access).
 *
 * WHAT IT CARRIES: profile, declared age and terms version, settings, registered servers (without credentials),
 * gateway tokens (without their value or fingerprint), sessions and devices, trust declarations (summary: the
 * sealed record is in `/trust-declarations/export`), moderation measures affecting them (with the explanation
 * given to them, WITHOUT the owner's internal note), what they declared when suspended, and their notices.
 * WHAT IT NEVER CARRIES: the account's activity/security log (failed attempts, IP…: only the owner sees it
 * from their panel and it is provided on request), passwords, tokens or secrets (not even encrypted), fingerprints, keys, internal
 * evasion signals or internal notes. Publications and media live in the MCP server, not in the panel: this is noted in `notes`.
 */
import { desc, eq } from "drizzle-orm";
import { resumenesVigentes } from "../admin/permisos";
import { anotar } from "../auditoria";
import {
  ajustesUsuario,
  avisos,
  cuentasVinculadas,
  declaracionesCuenta,
  declaracionesConfianza,
  declaracionesEdad,
  dispositivos,
  medidasCuenta,
  servidoresMcp,
  session,
  tokensGateway,
  user,
} from "../bd/esquema";
import { LimitadorGateway } from "../gateway/limite";
import { demasiadasPeticiones, noEncontrado } from "./errores";
import { exigirSesionLimitada, ipDe, json, type Servidor } from "./contexto";

/** Downloads per minute and person (it is a heavy query; normal use is once a year). */
export const MAX_EXPORTACIONES_POR_MINUTO = 3;
const MAX_FILAS = 5000;
const limitadores = new WeakMap<Servidor, LimitadorGateway>();

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export async function miExportacion(req: Request, srv: Servidor): Promise<Response> {
  const s = await exigirSesionLimitada(req, srv);
  let l = limitadores.get(srv);
  if (!l) limitadores.set(srv, (l = new LimitadorGateway(MAX_EXPORTACIONES_POR_MINUTO)));
  const r = l.intentar(s.idUsuario);
  if (!r.permitido) throw demasiadasPeticiones(r.reintentarEnS);

  const id = s.idUsuario;
  const [u] = await srv.bd.select().from(user).where(eq(user.id, id));
  if (!u) throw noEncontrado();
  const bd = srv.bd;
  const [ajustes] = await bd.select().from(ajustesUsuario).where(eq(ajustesUsuario.userId, id));
  const [edad] = await bd.select().from(declaracionesEdad).where(eq(declaracionesEdad.cuenta, id));
  const servidores = await bd.select().from(servidoresMcp).where(eq(servidoresMcp.propietario, id));
  const tokens = await bd.select().from(tokensGateway).where(eq(tokensGateway.propietario, id));
  const sesiones = await bd.select().from(session).where(eq(session.userId, id));
  const equipos = await bd.select().from(dispositivos).where(eq(dispositivos.userId, id));
  const vinculadas = await bd
    .select()
    .from(cuentasVinculadas)
    .where(eq(cuentasVinculadas.userId, id));
  const declaraciones = await bd
    .select()
    .from(declaracionesConfianza)
    .where(eq(declaracionesConfianza.usuario, id))
    .orderBy(desc(declaracionesConfianza.secuencia))
    .limit(MAX_FILAS);
  const medidas = await bd
    .select()
    .from(medidasCuenta)
    .where(eq(medidasCuenta.cuenta, id))
    .orderBy(desc(medidasCuenta.creadaEn))
    .limit(MAX_FILAS);
  const suyas = await bd
    .select()
    .from(declaracionesCuenta)
    .where(eq(declaracionesCuenta.cuenta, id));
  const permisos = (await resumenesVigentes(bd, [id])).get(id);
  const buzon = await bd
    .select()
    .from(avisos)
    .where(eq(avisos.propietario, id))
    .orderBy(desc(avisos.creadoEn))
    .limit(MAX_FILAS);

  await anotar(bd, { actor: id, propietario: id, accion: "cuenta.exportar", ip: ipDe(req) });

  const cuerpo = {
    exported_at: new Date().toISOString(),
    notes: [
      "Las publicaciones, medios y la cola de publicación viven en tu servidor MCP, no en el panel: pídelos allí.",
      "No incluimos contraseñas, tokens ni secretos (ni siquiera cifrados) ni valores internos de seguridad.",
      "El registro de declaraciones de confianza con sellos completos está en /trust-declarations/export.",
    ],
    profile: {
      id: u.id,
      name: u.name,
      email: u.email,
      recovery_email: u.correoRecuperacion ?? null,
      email_verified: u.emailVerified,
      created_at: iso(u.createdAt),
      role: u.rol,
      status: u.estado,
      warnings: u.avisosN,
      two_factor_enabled: u.twoFactorEnabled === true,
      last_access_at: iso(u.ultimoAccesoEn),
      deletion_scheduled_at: iso(u.bajaProgramadaEn),
    },
    // Standing administration permissions (if a delegate); empty if none.
    admin_permissions: permisos
      ? { permissions: permisos.permisos, expires_at: iso(permisos.caducaEn) }
      : null,
    age_declaration: edad
      ? {
          birth_date: edad.fechaNacimiento,
          declared_at: iso(edad.declaradaEn),
          terms_version: edad.versionTerminos,
          privacy_version: edad.versionPrivacidad,
        }
      : null,
    settings: ajustes
      ? { trash_days: ajustes.diasPapelera, confirmations: ajustes.confirmaciones }
      : null,
    servers: servidores.map((x) => ({
      id: x.id,
      name: x.nombre,
      slug: x.slug,
      origin: x.origen,
      category: x.categoria,
      host: x.host,
      url: x.urlCanonica,
      connected: x.conectado,
      created_at: iso(x.creadoEn),
    })),
    gateway_tokens: tokens.map((t) => ({
      id: t.id,
      name: t.nombre,
      all_servers: t.todos,
      servers: t.servidores,
      created_at: iso(t.creadoEn),
      last_used_at: iso(t.ultimoUso),
      revoked_at: iso(t.revocadoEn),
      expires_at: iso(t.expiraEn),
      warn_days: t.avisoDias,
    })),
    sessions: sesiones.map((x) => ({
      created_at: iso(x.createdAt),
      expires_at: iso(x.expiresAt),
      ip: x.ipAddress,
      user_agent: x.userAgent,
    })),
    devices: equipos.map((x) => ({
      summary: x.resumen,
      first_seen_at: iso(x.creadoEn),
      last_seen_at: iso(x.vistoEn),
    })),
    // Linked Google, Microsoft or GitHub accounts: only what we store; never tokens.
    linked_accounts: vinculadas.map((x) => ({
      provider: x.proveedor,
      email: x.correoProveedor,
      email_verified: x.correoVerificado,
      linked_at: iso(x.vinculadaEn),
      last_used_at: iso(x.ultimoUsoEn),
    })),
    trust_declarations: declaraciones.map((x) => ({
      sequence: x.secuencia,
      server_name: x.servidorNombre,
      host: x.host,
      text_version: x.textoVersion,
      accepted_at: iso(x.aceptadaEn),
      revoked_at: iso(x.revocadaEn),
    })),
    moderation_measures: medidas.map((m) => ({
      type: m.tipo,
      category: m.categoria,
      explanation: m.explicacion,
      from_status: m.estadoAnterior,
      to_status: m.estadoNuevo,
      created_at: iso(m.creadaEn),
    })),
    statements_you_sent: suyas.map((x) => ({ text: x.texto, created_at: iso(x.creadaEn) })),
    notices: buzon.map((n) => ({
      type: n.tipo,
      severity: n.severidad,
      created_at: iso(n.creadoEn),
      resolved_at: iso(n.resueltoEn),
    })),
  };
  const h = new Headers();
  h.set("content-disposition", 'attachment; filename="jhesclusa-mis-datos.json"');
  return json(cuerpo, 200, h);
}
