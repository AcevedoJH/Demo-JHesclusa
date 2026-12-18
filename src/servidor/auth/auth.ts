/**
 * Better Auth configuration, isolated in this module: the rest of the server does NOT import
 * `better-auth` directly, so the library could be replaced by touching only `src/servidor/auth/`.
 *
 * Decisions:
 *  - Registration is CLOSED (`disableSignUp`): accounts are created by the seeding script (the owner) and
 *    by the invitations flow.
 *  - Passwords use argon2id with a minimum of 12 characters.
 *  - TOTP second factor (any authenticator app) with 10 recovery codes.
 *  - Sessions last 7 days and are renewed on use; the cookie is HttpOnly and, in production, Secure.
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins/two-factor";
import { eq } from "drizzle-orm";
import * as esquema from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { hashContrasena, verificarContrasena } from "./contrasenas";

export const LONGITUD_MINIMA_CONTRASENA = 12;
const SIETE_DIAS = 60 * 60 * 24 * 7;

export interface OpcionesAuth {
  bd: Bd;
  /** `BETTER_AUTH_SECRET`: signs the cookies and encrypts the 2FA secret. Given by the ProveedorSecretos. */
  secreto: string;
  /** Public address of the panel (APP_URL). */
  urlBase: string;
  /** Allows creating accounts with `signUpEmail`: ONLY for the seeding script and the tests. */
  permitirAltas?: boolean;
  /** Sends the two-step verification code by email. Without it, that option does not exist. */
  enviarCodigo?: (persona: { id: string; email: string }, codigo: string) => Promise<void>;
}

export function crearAuth({
  bd,
  secreto,
  urlBase,
  permitirAltas = false,
  enviarCodigo,
}: OpcionesAuth) {
  const produccion = urlBase.startsWith("https://");
  return betterAuth({
    baseURL: urlBase,
    secret: secreto,
    database: drizzleAdapter(bd, {
      provider: "pg",
      // The adapter looks the tables up by these names (the library's own).
      schema: {
        user: esquema.user,
        session: esquema.session,
        account: esquema.account,
        verification: esquema.verification,
        twoFactor: esquema.twoFactor,
      },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: !permitirAltas,
      minPasswordLength: LONGITUD_MINIMA_CONTRASENA,
      maxPasswordLength: 128,
      password: {
        hash: hashContrasena,
        verify: ({ hash, password }) => verificarContrasena(hash, password),
      },
    },
    user: {
      additionalFields: {
        // The role is decided by the server (seeding or a grant by the owner), never by the client.
        rol: { type: "string", required: false, defaultValue: "user", input: false },
      },
    },
    session: { expiresIn: SIETE_DIAS, updateAge: 60 * 60 * 24 },
    databaseHooks: {
      session: {
        create: {
          // Signing in counts as activity (12-month inactivity rule). It is recorded on the account itself because
          // sessions are deleted when closed or expired. A failure here must NEVER prevent signing in.
          after: async (sesion) => {
            try {
              await bd
                .update(esquema.user)
                .set({ ultimoAccesoEn: new Date() })
                .where(eq(esquema.user.id, sesion.userId));
            } catch {
              /* the daily job fixes it using the most recent session */
            }
          },
        },
      },
    },
    advanced: {
      // In production, cookies only travel over HTTPS.
      useSecureCookies: produccion,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: produccion },
    },
    plugins: [
      twoFactor({
        issuer: "JHesclusa",
        totpOptions: { digits: 6, period: 30 },
        backupCodeOptions: { amount: 10, length: 10 },
        ...(enviarCodigo
          ? {
              otpOptions: {
                // 6 digits, 10 minutes, stored ONLY as a hash and 5 attempts per code.
                digits: 6,
                period: 10,
                storeOTP: "hashed" as const,
                allowedAttempts: 5,
                sendOTP: ({ user: u, otp }: { user: { id: string; email: string }; otp: string }) =>
                  enviarCodigo({ id: u.id, email: u.email }, otp),
              },
            }
          : {}),
      }),
    ],
  });
}

export type Auth = ReturnType<typeof crearAuth>;
