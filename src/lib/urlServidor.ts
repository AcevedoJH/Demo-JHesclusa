/**
 * Comprobaciones de la dirección de un servidor MCP externo (doc 12 §5 y doc 06 T5).
 * En el navegador solo sirven para avisar rápido y para mostrar el dominio en la declaración;
 * el servidor real repite TODAS las comprobaciones (protección contra SSRF: ni redes internas,
 * ni direcciones privadas, ni redirecciones).
 */

/** Devuelve el dominio (con puerto, si lo hay) de una dirección HTTPS válida; si no, una cadena vacía. */
export function dominioDe(texto: string): string {
  try {
    const url = new URL(texto.trim());
    return url.protocol === "https:" && url.username === "" && url.password === "" ? url.host : "";
  } catch {
    return "";
  }
}

/**
 * true si el dominio parece de una red interna o una IP literal (no es un servidor público):
 * localhost, nombres sin punto, .local, .internal, direcciones IPv4 o IPv6.
 */
export function esDominioInterno(host: string): boolean {
  const h = host.toLowerCase().replace(/:\d+$/, "");
  if (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  )
    return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":") || h.startsWith("[")) return true;
  return !h.includes(".");
}

/** true si la dirección es HTTPS, sin credenciales y apunta a un dominio público. */
export function urlServidorPermitida(texto: string): boolean {
  const host = dominioDe(texto);
  return host !== "" && !esDominioInterno(host);
}

/** Convierte un nombre en un «slug» para la dirección del gateway: minúsculas, sin acentos, con guiones. */
export function slugDe(nombre: string): string {
  return (
    nombre
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "") // quita los acentos
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "servidor"
  );
}
