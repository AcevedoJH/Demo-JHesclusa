/**
 * Formularios PÚBLICOS (BE-17; doc 11 §8, doc 06): contacto con soporte y denuncias de contenido ilícito (DSA art. 16).
 *   - `POST /contact`        mensaje al soporte (correo obligatorio para poder responder).
 *   - `POST /abuse-reports`  denuncia: qué contenido, dónde, por qué, nombre y correo (obligatorios salvo abuso sexual
 *                            infantil, art. 16.2.c) y declaración de buena fe (art. 16.2.d).
 * Sin sesión. Defensas, por orden: límite de envíos por IP (`429 limit_reached`) → token anti-bot
 * (`VerificadorCaptcha`) → validación estricta → CAMPO TRAMPA (`website`: un robot lo rellena y recibe un acuse
 * «normal», pero no se guarda ni se envía nada). Se guarda en la base de datos y se devuelve un ACUSE con referencia.
 * Después, el correo de acuse y el aviso al titular se intentan por `EnviadorCorreo`; si no hay proveedor o falla,
 * NO se pierde nada: la denuncia ya está registrada (no depende de un flujo con aprobación ni de un agente).
 * Jamás se guarda la IP; la auditoría solo lleva la referencia, nunca el texto ni el correo.
 */
import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { anotar } from "../auditoria";
import { denuncias, mensajesContacto, user } from "../bd/esquema";
import { cadenaLimpia } from "../moderacion/texto";
import { ErrorHttp, validacion } from "./errores";
import { ipDe, json, leerJson, type Servidor } from "./contexto";

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const referencia = (prefijo: string) =>
  `${prefijo}-${Array.from({ length: 6 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("")}`;

const Correo = z.email().max(254);
const Trampa = z.string().max(500).default("");
const Captcha = z.string().max(4000).optional();

const Contacto = z
  .object({
    type: z.enum(["doubt", "problem", "suggestion"]),
    subject: cadenaLimpia(z.string().min(1).max(120)),
    message: cadenaLimpia(z.string().min(1).max(2000)),
    email: Correo,
    website: Trampa,
    captcha_token: Captcha,
  })
  .strict();

const Denuncia = z
  .object({
    content: cadenaLimpia(z.string().min(1).max(2000)),
    location: cadenaLimpia(z.string().min(1).max(500)),
    reason: cadenaLimpia(z.string().min(1).max(2000)),
    name: cadenaLimpia(z.string().max(120)).default(""),
    email: z.union([Correo, z.literal("")]).default(""),
    good_faith: z.boolean(),
    child_abuse: z.boolean().default(false),
    website: Trampa,
    captcha_token: Captcha,
  })
  .strict();

/** Mismo control para los dos formularios: límite de envíos y token anti-bot. */
async function filtrar(
  req: Request,
  srv: Servidor,
  accion: "contact" | "abuse",
  token: string | undefined,
): Promise<string> {
  const ip = ipDe(req);
  const esperaIp = srv.limiteFormularios.espera(ip);
  if (esperaIp !== null) throw new ErrorHttp(429, "limit_reached", { retryAfter: esperaIp });
  if (!(await srv.captcha.verificar(token, accion, ip))) throw new ErrorHttp(403, "captcha_failed");
  return ip;
}

/**
 * `GET /public-config`: lo único que el navegador necesita saber antes de enviar un formulario. Sin sesión. La clave
 * de SITIO de reCAPTCHA es pública por diseño (el secreto no sale nunca del servidor); `null` = sin reCAPTCHA.
 */
export async function configPublica(_req: Request, srv: Servidor): Promise<Response> {
  return json({ recaptcha_site_key: srv.config.RECAPTCHA_SITE_KEY ?? null });
}

/** Intenta un correo sin que un fallo (o la falta de proveedor) rompa la petición. */
async function intentarCorreo(srv: Servidor, para: string, asunto: string, texto: string) {
  try {
    // Acuses y avisos de formularios: todos son «report_ack» para el Worker (límites y estadísticas).
    await srv.correo.enviar({ para, asunto, texto, tipo: "report_ack" });
  } catch {
    /* el registro ya está guardado: el correo es un extra */
  }
}

async function correoDelTitular(srv: Servidor): Promise<string | null> {
  const [t] = await srv.bd.select({ email: user.email }).from(user).where(eq(user.rol, "owner"));
  return t?.email ?? null;
}

export async function contactoEnviar(req: Request, srv: Servidor): Promise<Response> {
  const c = await leerJson(req, Contacto);
  const ip = await filtrar(req, srv, "contact", c.captcha_token);
  srv.limiteFormularios.anotar(ip);
  const ref = referencia("SOP");
  const recibidaEn = new Date();
  // Campo trampa lleno = robot: acuse normal, pero no se guarda ni se envía nada.
  if (c.website.trim() !== "")
    return json({ reference: ref, received_at: recibidaEn.toISOString() }, 201);

  await srv.bd.insert(mensajesContacto).values({
    referencia: ref,
    tipo: c.type,
    asunto: c.subject.trim(),
    mensaje: c.message.trim(),
    correo: c.email.trim().toLowerCase(),
    recibidaEn,
  });
  await anotar(srv.bd, { actor: "publico", accion: "formulario.contacto", referencia: ref });
  await intentarCorreo(
    srv,
    c.email,
    `Hemos recibido tu mensaje (${ref})`,
    `Hemos recibido tu mensaje al soporte con la referencia ${ref}. Te responderemos a este correo.`,
  );
  const titular = await correoDelTitular(srv);
  if (titular)
    await intentarCorreo(
      srv,
      titular,
      `Nuevo mensaje de soporte ${ref}`,
      `Hay un mensaje nuevo (${ref}) en el panel.`,
    );
  return json({ reference: ref, received_at: recibidaEn.toISOString() }, 201);
}

export async function denunciaEnviar(req: Request, srv: Servidor): Promise<Response> {
  const d = await leerJson(req, Denuncia);
  const ip = await filtrar(req, srv, "abuse", d.captcha_token);
  // Reglas del art. 16: declaración de buena fe siempre; nombre y correo salvo abuso sexual infantil.
  const errores: { field: string; code: string }[] = [];
  if (!d.good_faith) errores.push({ field: "good_faith", code: "required" });
  const nombre = d.name.trim();
  const correo = d.email.trim().toLowerCase();
  if (!d.child_abuse && nombre === "") errores.push({ field: "name", code: "required" });
  if (!d.child_abuse && correo === "") errores.push({ field: "email", code: "required" });
  if (errores.length > 0) throw validacion(errores);

  srv.limiteFormularios.anotar(ip);
  const ref = referencia("DEN");
  const recibidaEn = new Date();
  if (d.website.trim() !== "")
    return json({ reference: ref, received_at: recibidaEn.toISOString() }, 201);

  await srv.bd.insert(denuncias).values({
    referencia: ref,
    contenido: d.content.trim(),
    ubicacion: d.location.trim(),
    motivo: d.reason.trim(),
    nombre: nombre || null,
    correo: correo || null,
    buenaFe: true,
    abusoInfantil: d.child_abuse,
    recibidaEn,
  });
  await anotar(srv.bd, {
    actor: "publico",
    accion: "formulario.denuncia",
    referencia: ref,
    detalles: { abuso_infantil: d.child_abuse },
  });
  // Acuse de recibo (DSA art. 16.4) a quien avisa, si dejó correo.
  if (correo)
    await intentarCorreo(
      srv,
      correo,
      `Hemos recibido tu aviso (${ref})`,
      `Hemos recibido tu aviso de contenido ilícito con la referencia ${ref}. Lo revisaremos sin demora indebida y te comunicaremos la decisión.`,
    );
  const titular = await correoDelTitular(srv);
  if (titular)
    await intentarCorreo(
      srv,
      titular,
      `Nueva denuncia ${ref}`,
      `Hay una denuncia nueva (${ref}) pendiente de revisar.`,
    );
  return json({ reference: ref, received_at: recibidaEn.toISOString() }, 201);
}
