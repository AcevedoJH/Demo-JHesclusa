/**
 * Configuración de Better Auth (ADR-006), aislada en este módulo: el resto del servidor NO importa
 * `better-auth` directamente, así se podría cambiar de librería tocando solo `src/servidor/auth/`
 * (doc 20 §5.2).
 *
 * Decisiones (doc 20 y doc 06):
 *  - El registro está CERRADO (`disableSignUp`): las cuentas las crea el script de siembra (titular) y,
 *    en el hito 3, el flujo de invitaciones.
 *  - Contraseñas con argon2id y mínimo de 12 caracteres.
 *  - Segundo factor TOTP (cualquier aplicación autenticadora) con 10 códigos de recuperación.
 *  - Sesiones de 7 días que se renuevan al usarlas; la cookie es HttpOnly y, en producción, Secure.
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
  /** `BETTER_AUTH_SECRET`: firma las cookies y cifra el secreto del 2FA. Lo da el ProveedorSecretos. */
  secreto: string;
  /** Dirección pública del panel (APP_URL). */
  urlBase: string;
  /** Permite crear cuentas con `signUpEmail`: SOLO para el script de siembra y las pruebas. */
  permitirAltas?: boolean;
  /** Envía el código de la verificación en dos pasos por correo. Sin él, esa opción no existe. */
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
      // El adaptador busca las tablas por estos nombres (los de la librería).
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
        // El rol lo decide el servidor (siembra o concesión del titular), nunca el cliente.
        rol: { type: "string", required: false, defaultValue: "user", input: false },
      },
    },
    session: { expiresIn: SIETE_DIAS, updateAge: 60 * 60 * 24 },
    databaseHooks: {
      session: {
        create: {
          // Iniciar sesión cuenta como actividad (inactividad de 12 meses, doc 20 §3.8b). Se anota en la propia
          // cuenta porque las sesiones se borran al cerrarlas o caducar. Un fallo aquí NUNCA debe impedir entrar.
          after: async (sesion) => {
            try {
              await bd
                .update(esquema.user)
                .set({ ultimoAccesoEn: new Date() })
                .where(eq(esquema.user.id, sesion.userId));
            } catch {
              /* la tarea diaria lo corrige con la sesión más reciente */
            }
          },
        },
      },
    },
    advanced: {
      // En producción las cookies solo viajan por HTTPS.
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
                // 6 dígitos, 10 minutos, guardado SOLO como huella y 5 intentos por código.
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
