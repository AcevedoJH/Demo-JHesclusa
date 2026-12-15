/**
 * `PUT /me/profile` — perfil de la persona (punto 12 del plan de ajustes, 2026-12-16).
 *
 * Tres datos distintos, que no hay que confundir:
 *  - `name`: NOMBRE DE USUARIO, el que se ve en el panel (barra lateral). Libre, 1–60 caracteres.
 *  - `full_name`: NOMBRE COMPLETO REAL, obligatorio al registrarse y SOLO para moderación y requerimientos legales
 *    (no se muestra a nadie salvo al titular al gestionar la cuenta). Cambiarlo exige volver a declarar que es
 *    verdadero (`identity_declaration: true`); queda anotado en la auditoría (sin el texto) y se guarda la fecha.
 *  - `avatar`: id de un avatar prediseñado (`lib/avatares.ts`) o `null` para volver a las iniciales. No se suben fotos.
 *
 * Nada de esto toca el correo ni el acceso, así que no pide contraseña. Se normaliza a NFC y se recorta; sin
 * caracteres de control (saltos de línea, tabuladores…).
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

/** Caracteres de control Unicode (C0, DEL y C1): no tienen sitio en un nombre. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** Texto recortado, en NFC y sin caracteres de control, entre `min` y `max` caracteres. */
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
/** Nombre real: al menos 3 caracteres y una letra (no vale «123» ni «...»). */
export const NombreCompleto = texto(NOMBRE_COMPLETO_MIN, NOMBRE_COMPLETO_MAX).refine((v) =>
  /\p{L}/u.test(v),
);

const Cuerpo = z
  .object({
    name: NombreUsuario.optional(),
    full_name: NombreCompleto.optional(),
    /** Declaración de que el nombre completo es verdadero y propio: obligatoria si se envía `full_name`. */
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
