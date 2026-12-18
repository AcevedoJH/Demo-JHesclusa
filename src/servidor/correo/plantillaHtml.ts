/**
 * HTML TEMPLATE OF THE PANEL'S EMAILS.
 *
 * Why it exists: a text-only email with a long link looks like a scam to the user (and spam
 * filters like it less). This template gives a simple, clean email with the brand's colours: title,
 * a few paragraphs, ONE button and a discreet footer. The plain text is ALWAYS still sent as the alternative
 * (`multipart/alternative`): it improves delivery and is what clients without HTML show.
 *
 * Rules so it does NOT go to "Promotions" or to spam (checked by hand):
 *   - No images: the brand is text ("JHesclusa" in bold). No remote logo, no banners, no tracking pixels.
 *   - No JavaScript, forms, iframes, external `<style>` or web fonts: only tables and inline styles, which are
 *     the only thing all mail clients respect (the notice Worker rejects the rest).
 *   - Links only `https`, with the panel's own domain (the same as the sender): no shorteners.
 *   - A single action button; the rest is text. No UPPERCASE, exclamation marks or sales language.
 *   - Language and meaning identical to the plain text's: the HTML is only a better presentation of the same message.
 *
 * Security: ALL text that is not from the template goes through `esc()` (escapes `& < > " '`). Callers pass plain
 * text, never HTML. The button's link is validated (only `https://`).
 *
 * Colours (those of `tokens.css`, light theme): background #f5f6f8, card #ffffff, border #dfe3ea, text #1b1f27,
 * muted #5d6675, accent (button) #2f6df6 with white text, navy #0b1b4a for the title.
 */

/** Escapes text to put it inside HTML (content or an attribute in double quotes). */
export function esc(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface DatosCorreoHtml {
  idioma: "es" | "en";
  /** Base address of the panel (no trailing slash). The logo and the legal links are only added if it is `https://`. */
  origen: string;
  titulo: string;
  /** Plain-text paragraphs (they are escaped). */
  parrafos: string[];
  /** The action button (optional): short text and an `https://` link. */
  boton?: { texto: string; enlace: string };
  /** Small muted lines under the button (they are escaped). */
  notas?: string[];
  /**
   * A small text link (not a button) under the notes, for things like "change this notice in Preferences".
   * It is only added if the address is `https://`; otherwise nothing appears.
   */
  enlaceNota?: { texto: string; enlace: string };
}

const TEXTO = {
  es: {
    legal: "Términos",
    privacidad: "Privacidad",
    pie: "Has recibido este mensaje porque alguien usó tu dirección en JHesclusa.",
  },
  en: {
    legal: "Terms",
    privacidad: "Privacy",
    pie: "You received this message because someone used your address on JHesclusa.",
  },
} as const;

const FUENTE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** `true` if the address is a well-formed `https://` URL. */
function esHttps(u: string): boolean {
  try {
    return new URL(u).protocol === "https:";
  } catch {
    return false;
  }
}

/** Returns the email's complete HTML (a minimal document, with tables and inline styles). */
export function correoHtml(d: DatosCorreoHtml): string {
  const t = TEXTO[d.idioma];
  const conHttps = esHttps(d.origen);

  // Brand: TEXT ONLY, no image. A remote image depends on the mail client (or its proxy, like Gmail's) being
  // able to download it and, if that fails, a broken icon appears; text is always visible and also helps delivery.
  const logo = `<span style="font-family:${FUENTE};font-size:20px;line-height:24px;font-weight:700;letter-spacing:-0.2px;color:#0b1b4a">JHesclusa</span>`;

  const parrafos = d.parrafos
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-family:${FUENTE};font-size:16px;line-height:24px;color:#1b1f27">${esc(p)}</p>`,
    )
    .join("");

  // "Client-proof" button: a table cell with the background colour and the link inside (it also works in
  // Outlook, which ignores the padding of a bare link). If the link is not https, no button is added.
  const boton =
    d.boton && esHttps(d.boton.enlace)
      ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0 8px"><tr><td align="center" bgcolor="#2f6df6" style="border-radius:8px;background-color:#2f6df6"><a href="${esc(d.boton.enlace)}" style="display:inline-block;padding:13px 26px;font-family:${FUENTE};font-size:16px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:8px">${esc(d.boton.texto)}</a></td></tr></table>`
      : "";

  const notas = (d.notas ?? [])
    .map(
      (n) =>
        `<p style="margin:10px 0 0;font-family:${FUENTE};font-size:13px;line-height:20px;color:#5d6675">${esc(n)}</p>`,
    )
    .join("");

  const enlaceNota =
    d.enlaceNota && esHttps(d.enlaceNota.enlace)
      ? `<p style="margin:6px 0 0;font-family:${FUENTE};font-size:13px;line-height:20px"><a href="${esc(d.enlaceNota.enlace)}" style="color:#2f6df6">${esc(d.enlaceNota.texto)}</a></p>`
      : "";

  const enlaces = conHttps
    ? `<a href="${esc(d.origen)}/terms" style="color:#5d6675">${t.legal}</a> · <a href="${esc(d.origen)}/privacy" style="color:#5d6675">${t.privacidad}</a>`
    : `${t.legal} · ${t.privacidad}`;

  return [
    `<!DOCTYPE html>`,
    `<html lang="${d.idioma}"><head><title>${esc(d.titulo)}</title></head>`,
    `<body style="margin:0;padding:0;background-color:#f5f6f8" bgcolor="#f5f6f8">`,
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f5f6f8" style="background-color:#f5f6f8"><tr><td align="center" style="padding:28px 12px">`,
    `<table role="presentation" width="520" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:520px">`,
    // White card with an accent stripe on top.
    `<tr><td height="4" style="height:4px;line-height:4px;font-size:0;background-color:#2f6df6;border-radius:12px 12px 0 0" bgcolor="#2f6df6">&nbsp;</td></tr>`,
    `<tr><td bgcolor="#ffffff" style="background-color:#ffffff;border:1px solid #dfe3ea;border-top:0;border-radius:0 0 12px 12px;padding:28px 28px 26px">`,
    `<div style="margin:0 0 22px">${logo}</div>`,
    `<h1 style="margin:0 0 16px;font-family:${FUENTE};font-size:22px;line-height:28px;font-weight:700;color:#0b1b4a">${esc(d.titulo)}</h1>`,
    parrafos,
    boton,
    notas,
    enlaceNota,
    `</td></tr>`,
    `<tr><td align="center" style="padding:16px 8px 0;font-family:${FUENTE};font-size:12px;line-height:18px;color:#5d6675">${esc(t.pie)}<br>${enlaces}</td></tr>`,
    `</table></td></tr></table></body></html>`,
  ].join("");
}
