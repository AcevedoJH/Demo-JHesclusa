/**
 * Own robots.txt. Public pages may be crawled; the API and the MCP are not content for search engines.
 * Note: if "Manage your robots.txt" (AI Crawl Control) is active in Cloudflare, Cloudflare prepends
 * its "Content-Signal" block, which Lighthouse considers invalid (SEO 92). Disable it there.
 */
import type { MetadataRoute } from "next";
import { URL_PUBLICA } from "@/configuracion/sitio";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/mcp/"] }],
    host: URL_PUBLICA,
  };
}
