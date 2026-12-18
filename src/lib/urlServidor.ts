/**
 * Checks of an external MCP server's address.
 * In the browser they only serve to warn quickly and to show the domain in the declaration;
 * the real server repeats ALL the checks (SSRF protection: no internal networks,
 * no private addresses, no redirects).
 */

/** Returns the domain (with port, if any) of a valid HTTPS address; otherwise, an empty string. */
export function dominioDe(texto: string): string {
  try {
    const url = new URL(texto.trim());
    return url.protocol === "https:" && url.username === "" && url.password === "" ? url.host : "";
  } catch {
    return "";
  }
}

/**
 * true if the domain looks like an internal network or a literal IP (not a public server):
 * localhost, names without a dot, .local, .internal, IPv4 or IPv6 addresses.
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

/** true if the address is HTTPS, without credentials and points to a public domain. */
export function urlServidorPermitida(texto: string): boolean {
  const host = dominioDe(texto);
  return host !== "" && !esDominioInterno(host);
}

/** Turns a name into a "slug" for the gateway address: lowercase, without accents, with hyphens. */
export function slugDe(nombre: string): string {
  return (
    nombre
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "") // removes the accents
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "servidor"
  );
}
