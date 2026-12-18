/**
 * Sample data of the demo. Runs ONCE, on the first start (when the database has no owner yet): creates the owner,
 * two delegated administrators with different permissions, a few ordinary users and two abuse reports.
 *
 * Accounts go through the REAL sign-up and the REAL two-factor enrolment of the authentication library, so the
 * demo behaves exactly like production. The owner and the administrators must use an authenticator app (TOTP);
 * since nobody can scan a QR for a fake account, their TOTP seeds are written to `totp.json` and `/dev/correos`
 * shows the current 6-digit codes.
 */
import { eq } from "drizzle-orm";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { concederPermisos } from "../admin/permisos";
import { anotar } from "../auditoria";
import { crearAuth } from "../auth/auth";
import { sembrarTitular } from "../auth/siembra";
import { ajustesUsuario, denuncias, session, user } from "../bd/esquema";
import type { Bd } from "../bd/tipos";
import { codigoTotp } from "./totp";

/** Public sample password of EVERY demo account (they are fake and the demo only runs on localhost). */
export const CLAVE_DEMO = "demo-password-2026";

export const CUENTAS_DEMO = {
  titular: { correo: "owner@demo.example", nombre: "Demo Owner" },
  adminUsuarios: { correo: "admin.users@demo.example", nombre: "Admin Users" },
  adminModeracion: { correo: "admin.moderation@demo.example", nombre: "Admin Moderation" },
  usuarios: [
    { correo: "alice@demo.example", nombre: "Alice" },
    { correo: "bob@demo.example", nombre: "Bob" },
    { correo: "carol@demo.example", nombre: "Carol" },
  ],
} as const;

type AuthAbierta = ReturnType<typeof crearAuth>;
type SemillasTotp = Record<string, string>;

/** Creates an ordinary (verified) account and returns its id. */
async function crearCuenta(
  bd: Bd,
  auth: AuthAbierta,
  datos: { correo: string; nombre: string },
  rol: "admin" | "user",
): Promise<string> {
  const alta = await auth.api.signUpEmail({
    body: { email: datos.correo, password: CLAVE_DEMO, name: datos.nombre },
  });
  const id = alta.user.id;
  await bd.transaction(async (tx) => {
    await tx
      .update(user)
      .set({
        rol,
        emailVerified: true,
        nombreCompleto: `${datos.nombre} Example`,
        nombreDeclaradoEn: new Date(),
      })
      .where(eq(user.id, id));
    await tx.delete(session).where(eq(session.userId, id)); // sign-up opens a session: always log in normally
    await tx.insert(ajustesUsuario).values({ userId: id }).onConflictDoNothing();
  });
  return id;
}

/** Enrols an authenticator app through the library (sign in → enable → confirm with a real code). Returns the seed. */
async function activarAplicacion2fa(auth: AuthAbierta, correo: string): Promise<string> {
  const entrada = await auth.api.signInEmail({
    body: { email: correo, password: CLAVE_DEMO },
    returnHeaders: true,
  });
  const cookie = (entrada.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const cabeceras = new Headers({ cookie });
  const inicio = await auth.api.enableTwoFactor({
    body: { password: CLAVE_DEMO },
    headers: cabeceras,
  });
  if (inicio.method !== "totp") throw new Error("demo seed: unexpected 2FA method");
  const semilla = new URL(inicio.totpURI).searchParams.get("secret");
  if (!semilla) throw new Error("demo seed: no TOTP secret");
  const codigo = codigoTotp(semilla);
  await auth.api.verifyTOTP({ body: { code: codigo }, headers: cabeceras });
  return semilla;
}

export async function sembrarDemo(
  bd: Bd,
  opciones: { secretoAuth: string; urlBase: string; carpetaDatos: string },
): Promise<{ sembrado: boolean }> {
  const hayTitular = await bd.select({ id: user.id }).from(user).where(eq(user.rol, "owner"));
  if (hayTitular.length > 0) return { sembrado: false };

  const auth = crearAuth({
    bd,
    secreto: opciones.secretoAuth,
    urlBase: opciones.urlBase,
    permitirAltas: true,
  });
  const semillas: SemillasTotp = {};

  // Owner.
  const titular = await sembrarTitular(bd, auth, {
    correo: CUENTAS_DEMO.titular.correo,
    nombre: CUENTAS_DEMO.titular.nombre,
    contrasena: CLAVE_DEMO,
  });
  if (!titular.creado) throw new Error("demo seed: owner not created");

  // Delegated administrators with DIFFERENT permissions (one of them expiring in 5 days).
  const idAdminUsuarios = await crearCuenta(bd, auth, CUENTAS_DEMO.adminUsuarios, "admin");
  const idAdminModeracion = await crearCuenta(bd, auth, CUENTAS_DEMO.adminModeracion, "admin");
  await concederPermisos(bd, {
    userId: idAdminUsuarios,
    permisos: ["users_manage", "invitations_send"],
    por: titular.idUsuario,
    caducaEn: null,
    nota: "Demo: manages users and can send invitations",
  });
  await concederPermisos(bd, {
    userId: idAdminModeracion,
    permisos: ["moderation_manage"],
    por: titular.idUsuario,
    caducaEn: new Date(Date.now() + 5 * 24 * 3600 * 1000),
    nota: "Demo: moderation only, expires in 5 days",
  });

  // Ordinary users (no 2FA: the panel lets them in with just the password).
  const idsUsuarios: string[] = [];
  for (const u of CUENTAS_DEMO.usuarios) idsUsuarios.push(await crearCuenta(bd, auth, u, "user"));
  await bd
    .update(user)
    .set({ avisosN: 1, ultimoAvisoEn: new Date() })
    .where(eq(user.id, idsUsuarios[2]!));

  // Authenticator-app 2FA for the three privileged accounts (done last, once they exist).
  for (const c of [
    CUENTAS_DEMO.titular,
    CUENTAS_DEMO.adminUsuarios,
    CUENTAS_DEMO.adminModeracion,
  ]) {
    semillas[c.correo] = await activarAplicacion2fa(auth, c.correo);
    const [fila] = await bd.select({ id: user.id }).from(user).where(eq(user.email, c.correo));
    if (fila) await bd.delete(session).where(eq(session.userId, fila.id));
  }

  // Two abuse reports waiting for review.
  await bd.insert(denuncias).values([
    {
      referencia: "DEN-DEMO01",
      contenido: "Sample report: a post that looks like spam.",
      ubicacion: "https://example.com/post/1",
      motivo: "spam",
      nombre: "Sample Reporter",
      correo: "reporter@demo.example",
      buenaFe: true,
    },
    {
      referencia: "DEN-DEMO02",
      contenido: "Sample report: a misleading advertisement.",
      ubicacion: "https://example.com/post/2",
      motivo: "misleading",
      nombre: "Another Reporter",
      correo: "reporter2@demo.example",
      buenaFe: true,
      estado: "under_review",
    },
  ]);

  await anotar(bd, { actor: "sistema", accion: "demo.sembrar", propietario: titular.idUsuario });
  await mkdir(opciones.carpetaDatos, { recursive: true });
  await writeFile(join(opciones.carpetaDatos, "totp.json"), JSON.stringify(semillas, null, 2), {
    mode: 0o600,
  });
  return { sembrado: true };
}
