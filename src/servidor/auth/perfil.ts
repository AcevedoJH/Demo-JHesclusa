/**
 * Perfil de la persona con sesión (`GET /api/v1/me` y respuesta del login). Doc 30 §3 «Perfil».
 * Forma de la respuesta = lo que valida el frontend (`EsquemaYo`): campos en `snake_case`.
 */
import { metodoDosFactores } from "./dosFactoresCorreo";
import { and, desc, eq, gt } from "drizzle-orm";
import { PERMISOS_ADMIN, resumenesVigentes, type PermisoAdmin } from "../admin/permisos";
import { cambiosCorreo, session, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";

export type Rol = "owner" | "admin" | "user";
export type Permiso = PermisoAdmin;

export interface Perfil {
  email: string;
  /** Nombre de usuario (el visible). */
  name: string;
  /** Nombre completo real (solo moderación) y fecha en que declaró que es verdadero; avatar prediseñado. */
  full_name: string | null;
  full_name_declared_on: string;
  avatar: string | null;
  role: Rol;
  permissions: Permiso[];
  /** Momento exacto (ISO) en que caducan los permisos delegados; `null` = no caducan o no es delegado. */
  permissions_expire_at: string | null;
  pending_email: string | null;
  /** Correo de recuperación opcional y si ya está confirmado con su enlace (doc 20 §3.3). */
  recovery_email: string | null;
  recovery_email_verified: boolean;
  /** ¿Ha confirmado el correo con el enlace que se le mandó? (BE-12 a4) */
  email_verified: boolean;
  /** Fecha (AAAA-MM-DD) de la declaración de mayoría de edad; vacío si no hay (el titular no la hace). */
  age_declared_on: string;
  two_factor_enabled: boolean;
  /** Cómo la tiene: aplicación autenticadora (`totp`, factor fuerte) o código por correo (`email`). */
  two_factor_method: "totp" | "email" | null;
  passkeys: { id: string; name: string; created_on: string }[];
  sessions: { id: string; device: string; last_activity_at: string; current: boolean }[];
  deletion_scheduled_for: string | null;
  /** Por qué hay baja programada: la pidió la persona o la programó el sistema por inactividad (12 meses). */
  deletion_reason: "user" | "inactivity" | null;
}

/** Nombre legible del dispositivo a partir del `User-Agent` (sin librerías: lo justo para reconocerlo). */
export function nombreDeDispositivo(userAgent: string | null): string {
  if (!userAgent) return "Dispositivo desconocido";
  const navegador = /Edg\//.test(userAgent)
    ? "Edge"
    : /OPR\//.test(userAgent)
      ? "Opera"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Firefox\//.test(userAgent)
          ? "Firefox"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : "Navegador";
  const sistema = /Windows/.test(userAgent)
    ? "Windows"
    : /Android/.test(userAgent)
      ? "Android"
      : /iPhone|iPad/.test(userAgent)
        ? "iOS"
        : /Mac OS X/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "otro sistema";
  return `${navegador} en ${sistema}`;
}

/**
 * Permisos de administración vigentes: el titular tiene todos; un usuario normal con concesión VIGENTE en
 * `admin_grants` (BE-13) tiene los suyos y se muestra como `admin`; sin concesión (o caducada), ninguno y `user`.
 * Solo sirve para decidir qué se MUESTRA: el servidor lo vuelve a comprobar en cada petición.
 */
export async function permisosDe(
  bd: Bd,
  idUsuario: string,
  rol: Rol,
): Promise<{ rol: Rol; permisos: Permiso[]; caducaEn: Date | null }> {
  if (rol === "owner") return { rol, permisos: [...PERMISOS_ADMIN], caducaEn: null };
  const r = (await resumenesVigentes(bd, [idUsuario])).get(idUsuario);
  if (!r || r.permisos.length === 0) return { rol: "user", permisos: [], caducaEn: null };
  return { rol: "admin", permisos: r.permisos, caducaEn: r.caducaEn };
}

/** `tokenSesionActual`: el token de la sesión de esta petición, para marcar cuál es «este dispositivo». */
export async function obtenerPerfil(
  bd: Bd,
  idUsuario: string,
  tokenSesionActual: string,
): Promise<Perfil | null> {
  const [persona] = await bd.select().from(user).where(eq(user.id, idUsuario));
  if (!persona) return null;
  const sesiones = await bd
    .select()
    .from(session)
    .where(and(eq(session.userId, idUsuario), gt(session.expiresAt, new Date())))
    .orderBy(desc(session.updatedAt));
  const [pendiente] = await bd
    .select({ correoNuevo: cambiosCorreo.correoNuevo })
    .from(cambiosCorreo)
    .where(
      and(
        eq(cambiosCorreo.userId, idUsuario),
        eq(cambiosCorreo.estado, "pending"),
        gt(cambiosCorreo.caducaEn, new Date()),
      ),
    );
  const efectivo = await permisosDe(bd, idUsuario, persona.rol as Rol);
  return {
    email: persona.email,
    name: persona.name,
    full_name: persona.nombreCompleto ?? null,
    full_name_declared_on: persona.nombreDeclaradoEn
      ? persona.nombreDeclaradoEn.toISOString().slice(0, 10)
      : "",
    avatar: persona.avatar ?? null,
    role: efectivo.rol,
    permissions: efectivo.permisos,
    permissions_expire_at: efectivo.caducaEn ? efectivo.caducaEn.toISOString() : null,
    pending_email: pendiente?.correoNuevo ?? null,
    recovery_email: persona.correoRecuperacion ?? null,
    recovery_email_verified: persona.correoRecuperacionVerificado,
    email_verified: persona.emailVerified,
    age_declared_on: "",
    two_factor_enabled: persona.twoFactorEnabled ?? false,
    two_factor_method: await metodoDosFactores(bd, idUsuario, persona.twoFactorEnabled === true),
    passkeys: [],
    sessions: sesiones.map((s) => ({
      id: s.id,
      device: nombreDeDispositivo(s.userAgent),
      last_activity_at: s.updatedAt.toISOString(),
      current: s.token === tokenSesionActual,
    })),
    deletion_scheduled_for: persona.bajaProgramadaEn
      ? persona.bajaProgramadaEn.toISOString().slice(0, 10)
      : null,
    deletion_reason: !persona.bajaProgramadaEn
      ? null
      : persona.avisoInactividadEn
        ? "inactivity"
        : "user",
  };
}
