/**
 * Profile of the signed-in person (`GET /api/v1/me` and the login response).
 * Response shape = what the frontend validates (`EsquemaYo`): fields in `snake_case`.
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
  /** User name (the visible one). */
  name: string;
  /** Real full name (moderation only) and the date on which they declared it true; preset avatar. */
  full_name: string | null;
  full_name_declared_on: string;
  avatar: string | null;
  role: Rol;
  permissions: Permiso[];
  /** Exact moment (ISO) when the delegated permissions expire; `null` = they do not expire or the person is not a delegate. */
  permissions_expire_at: string | null;
  pending_email: string | null;
  /** Optional recovery email and whether it has been confirmed through its link. */
  recovery_email: string | null;
  recovery_email_verified: boolean;
  /** Has the person confirmed the email through the link that was sent? */
  email_verified: boolean;
  /** Date (YYYY-MM-DD) of the declaration of being of age; empty if there is none (the owner does not make one). */
  age_declared_on: string;
  two_factor_enabled: boolean;
  /** How they have it: authenticator app (`totp`, strong factor) or email code (`email`). */
  two_factor_method: "totp" | "email" | null;
  passkeys: { id: string; name: string; created_on: string }[];
  sessions: { id: string; device: string; last_activity_at: string; current: boolean }[];
  deletion_scheduled_for: string | null;
  /** Why a deletion is scheduled: the person asked for it, or the system scheduled it for inactivity (12 months). */
  deletion_reason: "user" | "inactivity" | null;
}

/** Readable device name from the `User-Agent` (no libraries: just enough to recognise it). */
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
 * Current administration permissions: the owner has all of them; an ordinary user with a CURRENT grant in
 * `admin_grants` has theirs and is shown as `admin`; without a grant (or an expired one), none and `user`.
 * It only decides what is SHOWN: the server checks it again on every request.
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

/** `tokenSesionActual`: the token of this request's session, to mark which one is "this device". */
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
