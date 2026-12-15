/**
 * PLANTILLA HTML DE LOS CORREOS DEL PANEL.
 *
 * Por qué existe: un correo de solo texto con un enlace largo parece una estafa a la vista del usuario (y a los
 * filtros de spam les gusta menos). Esta plantilla da un correo sencillo y limpio con los colores de la marca: título,
 * unos párrafos, UN botón y un pie discreto. El texto plano se sigue enviando SIEMPRE como alternativa
 * (`multipart/alternative`): mejora la entrega y es lo que ven los clientes sin HTML.
 *
 * Reglas para que NO se vaya a «Promociones» ni a spam (se comprobaron a mano; ver doc 39 §«Correos con formato»):
 *   - Sin imágenes: la marca es texto («JHesclusa» en negrita). Ni logo remoto ni banners ni píxeles de seguimiento.
 *   - Sin JavaScript, formularios, iframes, `<style>` externos ni fuentes web: solo tablas y estilos «en línea», que es
 *     lo único que todos los clientes de correo respetan (el Worker de avisos rechaza lo demás).
 *   - Enlaces solo `https`, con el dominio del propio panel (el mismo que el remitente): nada de acortadores.
 *   - Un único botón de acción; el resto es texto. Sin MAYÚSCULAS, signos de exclamación ni lenguaje de oferta.
 *   - Idioma y sentido iguales a los del texto plano: el HTML es solo una presentación mejor del mismo mensaje.
 *
 * Seguridad: TODO texto que no es de la plantilla pasa por `esc()` (escapa `& < > " '`). Quien llama pasa texto
 * plano, nunca HTML. El enlace del botón se valida (solo `https://`).
 *
 * Colores (los de `tokens.css`, tema claro): fondo #f5f6f8, tarjeta #ffffff, borde #dfe3ea, texto #1b1f27,
 * apagado #5d6675, acento (botón) #2f6df6 con texto blanco, marino #0b1b4a para el título.
 */

/** Escapa texto para ponerlo dentro de HTML (contenido o atributo entre comillas dobles). */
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
  /** Dirección base del panel (sin barra final). El logo y los enlaces legales solo se ponen si es `https://`. */
  origen: string;
  titulo: string;
  /** Párrafos de texto plano (se escapan). */
  parrafos: string[];
  /** El botón de acción (opcional): texto corto y enlace `https://`. */
  boton?: { texto: string; enlace: string };
  /** Líneas pequeñas y apagadas bajo el botón (se escapan). */
  notas?: string[];
  /**
   * Un enlace pequeño de texto (no es un botón) bajo las notas, para cosas como «cambiar este aviso en Preferencias».
   * Solo se pone si la dirección es `https://`; si no, no sale nada.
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

/** `true` si la dirección es una URL `https://` bien formada. */
function esHttps(u: string): boolean {
  try {
    return new URL(u).protocol === "https:";
  } catch {
    return false;
  }
}

/** Devuelve el HTML completo del correo (un documento mínimo, con tablas y estilos en línea). */
export function correoHtml(d: DatosCorreoHtml): string {
  const t = TEXTO[d.idioma];
  const conHttps = esHttps(d.origen);

  // Marca: SOLO TEXTO, sin imagen. Una imagen remota depende de que el cliente de correo (o su proxy, como el de
  // Gmail) pueda descargarla y, si falla, sale un icono roto; con texto siempre se ve y además suma a la entrega.
  const logo = `<span style="font-family:${FUENTE};font-size:20px;line-height:24px;font-weight:700;letter-spacing:-0.2px;color:#0b1b4a">JHesclusa</span>`;

  const parrafos = d.parrafos
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-family:${FUENTE};font-size:16px;line-height:24px;color:#1b1f27">${esc(p)}</p>`,
    )
    .join("");

  // Botón «a prueba de clientes»: una celda de tabla con el color de fondo y el enlace dentro (funciona también en
  // Outlook, que ignora el relleno de un enlace suelto). Si el enlace no es https, no se pone botón.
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
    // Tarjeta blanca con una franja de acento arriba.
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
