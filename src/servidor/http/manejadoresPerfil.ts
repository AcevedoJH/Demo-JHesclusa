/**
 * `PUT /me/profile` — the person's profile.
 *
 * Three different data, not to be confused:
 *  - `name`: USER NAME, the one shown in the panel (sidebar). Free, 1–60 characters.
 *  - `full_name`: REAL FULL NAME, mandatory when signing up and ONLY for moderation and legal requests
 *    (shown to nobody except the owner when managing the account). Changing it requires declaring again that it is
 *    true (`identity_declaration: true`); it is recorded in the audit trail (without the text) and the date is stored.
 *  - `avatar`: id of a predesigned avatar (`lib/avatares.ts`) or `null` to go back to initials. No photos are uploaded.
 *
 * None of this touches the email or sign-in, so no password is asked. It is normalised to NFC and trimmed; without
 * control characters (line breaks, tabs…).
 */
import { eq } from "drizzle-orm";
import { z } from "zod";
import { esAvatarValido } from "@/lib/avatares";
import { anotar } from "../auditoria";
import { user } from "../bd/esquema";
import {
  exigirMutacion,
  exigirSesion,
  ipDe,
  leerJson,
  sinContenido,
  type Servidor,
} from "./contexto";

export const NOMBRE_MAX = 60;
export const NOMBRE_COMPLETO_MIN = 3;
export const NOMBRE_COMPLETO_MAX = 100;

/** Unicode control characters (C0, DEL and C1): they have no place in a name. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** Text trimmed, in NFC and without control characters, between `min` and `max` characters. */
const texto = (min: number, max: number) =>
  z
    .string()
    .transform((v) => v.normalize("NFC").trim())
    .pipe(
      z
        .string()
        .min(min)
        .max(max)
        .refine((v) => !CONTROL.test(v)),
    );

export const NombreUsuario = texto(1, NOMBRE_MAX);
/** Real name: at least 3 characters and a letter ("123" or "..." do not count). */
export const NombreCompleto = texto(NOMBRE_COMPLETO_MIN, NOMBRE_COMPLETO_MAX).refine((v) =>
  /\p{L}/u.test(v),
);

const Cuerpo = z
  .object({
    name: NombreUsuario.optional(),
    full_name: NombreCompleto.optional(),
    /** Declaration that the full name is true and their own: mandatory if `full_name` is sent. */
    identity_declaration: z.literal(true).optional(),
    avatar: z.string().refine(esAvatarValido).nullable().optional(),
  })
  .strict()
  .refine((c) => Object.keys(c).some((k) => k !== "identity_declaration"))
  .refine((c) => c.full_name === undefined || c.identity_declaration === true);

export async function perfilGuardar(req: Request, srv: Servidor): Promise<Response> {
  exigirMutacion(req, srv);
  const s = await exigirSesion(req, srv);
  const c = await leerJson(req, Cuerpo);
  const cambios: Partial<typeof user.$inferInsert> = {};
  if (c.name !== undefined) cambios.name = c.name;
  if (c.avatar !== undefined) cambios.avatar = c.avatar;
  if (c.full_name !== undefined) {
    cambios.nombreCompleto = c.full_name;
    cambios.nombreDeclaradoEn = new Date();
  }
  await srv.bd.update(user).set(cambios).where(eq(user.id, s.idUsuario));
  const ip = ipDe(req);
  if (c.name !== undefined)
    await anotar(srv.bd, {
      actor: s.idUsuario,
      propietario: s.idUsuario,
      accion: "cuenta.cambiar_nombre",
      ip,
    });
  if (c.full_name !== undefined)
    await anotar(srv.bd, {
      actor: s.idUsuario,
      propietario: s.idUsuario,
      accion: "cuenta.cambiar_nombre_completo",
      ip,
    });
  if (c.avatar !== undefined)
    await anotar(srv.bd, {
      actor: s.idUsuario,
      propietario: s.idUsuario,
      accion: "cuenta.cambiar_avatar",
      ip,
    });
  return sinContenido();
}
