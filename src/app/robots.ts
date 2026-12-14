/**
 * robots.txt propio. Lo público se puede rastrear; la API y el MCP no son contenido para buscadores.
 * Ojo: si en Cloudflare está activo «Gestionar tu robots.txt» (AI Crawl Control), Cloudflare antepone
 * su bloque «Content-Signal», que Lighthouse da por inválido (SEO 92). Desactívalo allí.
 */
import type { MetadataRoute } from "next";
import { URL_PUBLICA } from "@/configuracion/sitio";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/mcp/"] }],
    host: URL_PUBLICA,
  };
}
