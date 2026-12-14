/**
 * Registro de los formularios públicos que entrega el WORKER DE FORMULARIOS (doc 43 §7):
 *   `POST /internal/forms`  { channel, reference, received_at, payload }  firmado con HMAC (`firmaFormularios.ts`).
 *
 * El Worker ya ha comprobado reCAPTCHA, límites y campo trampa, y ya ha enviado los correos: aquí SOLO se guarda el
 * registro (tablas `contact_messages` y `abuse_reports`, sin IP) y se anota en la auditoría la referencia (nunca el
 * texto ni el correo). Se vuelve a validar todo (defensa en profundidad: la firma prueba quién llama, no que el
 * contenido sea sensato).
 *
 * IDEMPOTENTE por referencia: repetir la misma entrega responde 200 `duplicate` y no duplica nada.
 * Sin secreto configurado (`FORMS_SIGNING_SECRET`) el punto de entrada responde 503 y no hace nada.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { anotar } from "../auditoria";
import { denuncias, mensajesContacto } from "../bd/esquema";
import { cadenaLimpia } from "../moderacion/texto";
import { demasiadasPeticiones, ErrorHttp, validacion } from "./errores";
import { verificarFirma } from "./firmaFormularios";
import { ipDe, json, type Servidor } from "./contexto";

export const MAX_CUERPO_INTERNO = 32 * 1024;

const Correo = z.email().max(254);
const Lang = z.enum(["es", "en"]).optional();
/** Campos de UNA línea (asunto, nombre, ubicación): sin saltos de línea ni caracteres de control, como en el Worker. */

const unaLinea = (max: number, minimo = 1) =>
  cadenaLimpia(z.string().min(minimo).max(max)).refine((t) => !/[\u0000-\u001f\u007f]/.test(t), {
    message: "invalid_characters",
  });

const Contacto = z
  .object({
    type: z.enum(["doubt", "problem", "suggestion"]),
    subject: unaLinea(120),
    message: cadenaLimpia(z.string().min(1).max(2000)),
    email: Correo,
    lang: Lang,
  })
  .strict();

const Denuncia = z
  .object({
    content: cadenaLimpia(z.string().min(1).max(2000)),
    location: unaLinea(500),
    reason: cadenaLimpia(z.string().min(1).max(2000)),
    name: unaLinea(120, 0).default(""),
    email: z.union([Correo, z.literal("")]).default(""),
    good_faith: z.literal(true),
    child_abuse: z.boolean().default(false),
    lang: Lang,
  })
  .strict()
  .refine((d) => d.child_abuse || (d.name !== "" && d.email !== ""), {
    message: "identity_required",
  });

const Marca = z.iso.datetime();
const Sobre = z.discriminatedUnion("channel", [
  z
    .object({
      channel: z.literal("contact"),
      reference: z.string().regex(/^SOP-[A-HJ-NP-Z2-9]{6}$/),
      received_at: Marca,
      payload: Contacto,
    })
    .strict(),
  z
    .object({
      channel: z.literal("abuse"),
      reference: z.string().regex(/^DEN-[A-HJ-NP-Z2-9]{6}$/),
      received_at: Marca,
      payload: Denuncia,
    })
    .strict(),
]);

/** La hora de recepción debe ser reciente: el Worker entrega al instante (un día de margen por si reintenta). */
const VENTANA_PASADO_MS = 24 * 60 * 60_000;
const VENTANA_FUTURO_MS = 5 * 60_000;

export async function formularioInterno(req: Request, srv: Servidor): Promise<Response> {
  if (!srv.firmaFormularios) throw new ErrorHttp(503, "not_configured");
  const declarado = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declarado) && declarado > MAX_CUERPO_INTERNO)
    throw new ErrorHttp(413, "payload_too_large");

  // Límite por ORIGEN de las firmas malas (como en el login): 20 fallos en 15 min desde una IP la bloquean. Se usa una
  // «cuenta» distinta en cada llamada para que solo cuente el contador por IP: nunca se bloquea «la ruta» entera, así
  // que el Worker legítimo (que no falla) no puede quedarse fuera por lo que haga un atacante.
  const ip = ipDe(req);
  const sinCuenta = `firma-formularios:${randomUUID()}`;
  const espera = srv.limitador.bloqueo(ip, sinCuenta);
  if (espera !== null) throw demasiadasPeticiones(espera);

  const texto = await req.text();
  if (Buffer.byteLength(texto) > MAX_CUERPO_INTERNO) throw new ErrorHttp(413, "payload_too_large");

  // La firma va ANTES que cualquier otra cosa: quien no la tiene no averigua nada del formato.
  if (verificarFirma(srv.firmaFormularios, req.headers, texto) !== "ok") {
    srv.limitador.registrarFallo(ip, sinCuenta);
    throw new ErrorHttp(401, "bad_signature");
  }

  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw validacion([{ field: "body", code: "invalid_json" }]);
  }
  const analizado = Sobre.safeParse(bruto);
  if (!analizado.success) {
    throw validacion(
      analizado.error.issues.map((i) => ({
        field: i.path.join(".") || "body",
        code: i.code === "too_big" ? "too_long" : "invalid",
      })),
    );
  }
  const s = analizado.data;
  const recibidaEn = new Date(s.received_at);
  const ahora = Date.now();
  if (
    recibidaEn.getTime() < ahora - VENTANA_PASADO_MS ||
    recibidaEn.getTime() > ahora + VENTANA_FUTURO_MS
  )
    throw validacion([{ field: "received_at", code: "out_of_range" }]);

  let nueva: boolean;
  if (s.channel === "contact") {
    const filas = await srv.bd
      .insert(mensajesContacto)
      .values({
        referencia: s.reference,
        tipo: s.payload.type,
        asunto: s.payload.subject,
        mensaje: s.payload.message,
        correo: s.payload.email,
        recibidaEn,
      })
      .onConflictDoNothing({ target: mensajesContacto.referencia })
      .returning({ id: mensajesContacto.id });
    nueva = filas.length > 0;
    if (nueva)
      await anotar(srv.bd, {
        actor: "publico",
        accion: "formulario.contacto",
        referencia: s.reference,
      });
  } else {
    const filas = await srv.bd
      .insert(denuncias)
      .values({
        referencia: s.reference,
        contenido: s.payload.content,
        ubicacion: s.payload.location,
        motivo: s.payload.reason,
        nombre: s.payload.name || null,
        correo: s.payload.email || null,
        buenaFe: true,
        abusoInfantil: s.payload.child_abuse,
        recibidaEn,
      })
      .onConflictDoNothing({ target: denuncias.referencia })
      .returning({ id: denuncias.id });
    nueva = filas.length > 0;
    if (nueva)
      await anotar(srv.bd, {
        actor: "publico",
        accion: "formulario.denuncia",
        referencia: s.reference,
        detalles: { abuso_infantil: s.payload.child_abuse },
      });
  }
  return json(
    nueva ? { reference: s.reference } : { reference: s.reference, duplicate: true },
    nueva ? 201 : 200,
  );
}
