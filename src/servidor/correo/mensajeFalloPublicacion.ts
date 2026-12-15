/**
 * Correo de «una publicación o un envío ha fallado» (Preferencias → Avisos, 2026-12-14). Va con el NOMBRE del servidor,
 * el tipo de envío (Instagram, webhook, correo) y la frase del motivo que ya da el MCP; NUNCA el texto de la
 * publicación, las direcciones, los destinatarios ni nada del contenido. Si hay varios fallos juntos, un solo correo.
 */
import type { MensajeCorreo } from "./enviador";
import { correoHtml } from "./plantillaHtml";

export interface FalloParaCorreo {
  servidor: string;
  /** `instagram`, `webhook` o `email`. */
  modulo: string;
  /** Frase del motivo (ya traducida por el MCP); puede faltar. */
  motivo: string | null;
}

export interface DatosFalloPublicacion {
  para: string;
  idioma: "es" | "en";
  origen: string;
  fallos: FalloParaCorreo[];
}

/** Líneas que se listan como máximo; el resto se resume en «y N más». */
export const MAX_FALLOS_LISTADOS = 10;

const NOMBRE_MODULO: Record<string, { es: string; en: string }> = {
  instagram: { es: "Instagram", en: "Instagram" },
  webhook: { es: "Webhook", en: "Webhook" },
  email: { es: "Correo", en: "Email" },
};

/** Un motivo cabe en una línea: sin saltos y con un máximo de caracteres. */
const limpio = (t: string | null) => (t ? t.replace(/\s+/g, " ").trim().slice(0, 200) : "");

export function mensajeFalloPublicacion(d: DatosFalloPublicacion): MensajeCorreo {
  const es = d.idioma !== "en";
  const n = d.fallos.length;
  const lineas = d.fallos.slice(0, MAX_FALLOS_LISTADOS).map((f) => {
    const mod = (NOMBRE_MODULO[f.modulo] ?? { es: f.modulo, en: f.modulo })[d.idioma];
    const motivo = limpio(f.motivo);
    return `• ${f.servidor} · ${mod}${motivo ? ` — ${motivo}` : ""}`;
  });
  if (n > MAX_FALLOS_LISTADOS) {
    lineas.push(
      es ? `… y ${n - MAX_FALLOS_LISTADOS} más.` : `… and ${n - MAX_FALLOS_LISTADOS} more.`,
    );
  }
  const intro = es
    ? n === 1
      ? "Una publicación o un envío ha fallado."
      : `${n} publicaciones o envíos han fallado.`
    : n === 1
      ? "A post or send has failed."
      : `${n} posts or sends have failed.`;
  const pie = es
    ? "Entra en el panel para ver el detalle: desde la bandeja puedes volver a intentarlo o corregirlo. Este correo no incluye el contenido de la publicación."
    : "Open the panel for details: from the inbox you can retry or fix it. This email does not include the content of the post.";
  const aviso = es
    ? "Puedes dejar de recibir estos correos en Ajustes → Preferencias → Avisos."
    : "You can stop these emails in Settings → Preferences → Notices.";
  const parrafos = [intro, ...lineas, pie];
  return {
    para: d.para,
    tipo: "service_down",
    idioma: d.idioma,
    asunto: es
      ? n === 1
        ? "Una publicación ha fallado"
        : `${n} publicaciones han fallado`
      : n === 1
        ? "A post has failed"
        : `${n} posts have failed`,
    texto: [...parrafos, "", aviso, "", d.origen].join("\n"),
    html: correoHtml({
      idioma: d.idioma,
      origen: d.origen,
      titulo: es ? "Una publicación ha fallado" : "A post has failed",
      parrafos,
      boton: { texto: es ? "Abrir la bandeja" : "Open the inbox", enlace: `${d.origen}/inbox` },
      notas: [aviso],
    }),
  };
}
